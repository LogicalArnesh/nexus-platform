"use client";

import { useCallback, useEffect, useMemo, useState, type ChangeEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { Activity, BarChart3, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Download, Dumbbell, ExternalLink, FileUp, HeartPulse, Loader2, Mail, Plus, RefreshCw, Sparkles, Trash2, Unplug } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type ForgePayload = {
  date: string; type: "workout" | "rest"; category: "strength" | "cardio" | "hybrid" | "other" | "rest";
  durationMinutes: number; volumeKg?: number; distanceKm?: number; sleepQuality: number | null; energy: number | null;
  notes: string; source: "manual" | "import" | "lyfta" | "strava"; provider?: "lyfta" | "strava"; externalId?: string;
  providerDetails?: Record<string, unknown>;
};
type ForgeEntry = { id: string; name: string; summary: string; payload: ForgePayload; created_at: string };
type View = "overview" | "activity" | "progress" | "calendar" | "log" | "connections";
type ForgeConnections = {
  strava: { connected: boolean; configured: boolean; displayName?: string | null; athleteId?: string | null; scopes?: string | null };
  lyfta: { connected: boolean; accountId?: string | null };
  email: { configured: boolean; destination: string };
};
const panel = "rounded-2xl border border-slate-700/70 bg-slate-900/65 p-4 sm:p-5";
const field = "w-full rounded-xl border border-slate-700/80 bg-slate-950/70 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/10";
const primary = "inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-300/25 bg-emerald-300/10 px-3.5 py-2.5 text-sm font-semibold text-emerald-100 transition hover:bg-emerald-300/15 disabled:cursor-not-allowed disabled:opacity-50";
const secondary = "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 px-3.5 py-2.5 text-sm font-medium text-slate-300 transition hover:border-slate-500 hover:text-white disabled:opacity-50";

function localDate(value = new Date()) {
  const year = value.getFullYear(), month = String(value.getMonth() + 1).padStart(2, "0"), day = String(value.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}
function dateFromKey(value: string) { return new Date(value + "T12:00:00"); }
function validPayload(value: unknown): value is ForgePayload {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<ForgePayload>;
  return typeof item.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.date)
    && (item.type === "workout" || item.type === "rest")
    && (item.sleepQuality == null || typeof item.sleepQuality === "number")
    && (item.energy == null || typeof item.energy === "number");
}
function numberInRange(value: string, min: number, max: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(min, Math.min(max, parsed)) : 0;
}
function prettyDate(value: string) {
  return dateFromKey(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}
function isLyftaImageUrl(value: unknown): value is string {
  if (typeof value !== "string" || !value) return false;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    return url.protocol === "https:" && ["apilyfta.com", "cdnlyfta.com"].some((domain) => host === domain || host.endsWith("." + domain));
  } catch {
    return false;
  }
}

export function ForgeWorkbench() {
  const [entries, setEntries] = useState<ForgeEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState<View>("overview");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<"ai" | "email" | "import" | "">("");
  const [reflection, setReflection] = useState("");
  const [connections, setConnections] = useState<ForgeConnections | null>(null);
  const [connectionsLoading, setConnectionsLoading] = useState(true);
  const [connectionBusy, setConnectionBusy] = useState<"lyfta-save" | "lyfta-sync" | "strava-sync" | "lyfta-disconnect" | "strava-disconnect" | "">("");
  const [lyftaApiKey, setLyftaApiKey] = useState("");
  const [lyftaPage, setLyftaPage] = useState(1);
  const [stravaPage, setStravaPage] = useState(1);
  const [syncSummary, setSyncSummary] = useState("");
  const [selectedLyftaExerciseId, setSelectedLyftaExerciseId] = useState("");
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [filter, setFilter] = useState<"all" | "workout" | "rest">("all");
  const [search, setSearch] = useState("");
  const [form, setForm] = useState({
    date: localDate(), type: "workout" as "workout" | "rest", title: "",
    category: "strength" as ForgePayload["category"], duration: "", volume: "", distance: "",
    sleep: "7", energy: "7", notes: "",
  });

  const refresh = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/nexus/projects?module=forge", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load Forge records.");
      const rows = Array.isArray(data.projects) ? data.projects : [];
      const parsed: ForgeEntry[] = rows.filter((row: any) => validPayload(row.payload)).map((row: any) => ({
        id: String(row.id), name: String(row.name || "Activity"), summary: String(row.summary || ""),
        payload: row.payload as ForgePayload, created_at: String(row.created_at || ""),
      }));
      setEntries(parsed.sort((a, b) => b.payload.date.localeCompare(a.payload.date) || b.created_at.localeCompare(a.created_at)));
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load Forge records."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const refreshConnections = useCallback(async () => {
    setConnectionsLoading(true);
    try {
      const response = await fetch("/api/forge/connections", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load connection status.");
      setConnections(data as ForgeConnections);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load connection status.");
    } finally {
      setConnectionsLoading(false);
    }
  }, []);
  useEffect(() => { void refreshConnections(); }, [refreshConnections]);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get("strava");
    if (status === "connected") setNotice("Strava connected successfully. You can now sync activity pages.");
    else if (status === "setup-required") setError("Strava app credentials are not configured on NEXUS yet.");
    else if (status === "denied") setError("Strava authorization was declined.");
    else if (status === "missing-scope") setError("Strava did not grant activity read permission. Reconnect and approve activity access.");
    else if (status) setError("Strava connection did not complete. Check the app setup and try again.");
    if (status) {
      window.history.replaceState({}, "", window.location.pathname);
      void refreshConnections();
    }
  }, [refreshConnections]);


  const today = localDate();
  const last7Start = localDate(new Date(Date.now() - 6 * 86400000));
  const last7 = useMemo(() => entries.filter((entry) => entry.payload.date >= last7Start && entry.payload.date <= today), [entries, last7Start, today]);
  const workouts = entries.filter((entry) => entry.payload.type === "workout");
  const rests = entries.filter((entry) => entry.payload.type === "rest");
  const weeklyMinutes = last7.filter((entry) => entry.payload.type === "workout").reduce((sum, entry) => sum + entry.payload.durationMinutes, 0);
  const daysLogged = new Set(last7.map((entry) => entry.payload.date)).size;
  const sleepRatings = last7.map((entry) => entry.payload.sleepQuality).filter((value): value is number => typeof value === "number");
  const energyRatings = last7.map((entry) => entry.payload.energy).filter((value): value is number => typeof value === "number");
  const avgSleep = sleepRatings.length ? (sleepRatings.reduce((sum, value) => sum + value, 0) / sleepRatings.length).toFixed(1) : "—";
  const avgEnergy = energyRatings.length ? (energyRatings.reduce((sum, value) => sum + value, 0) / energyRatings.length).toFixed(1) : "—";
  const recent = entries.slice(0, 8);
  const visibleEntries = useMemo(() => entries.filter((entry) => {
    const matchesType = filter === "all" || entry.payload.type === filter;
    const needle = search.trim().toLowerCase();
    const matchesSearch = !needle || (entry.name + " " + entry.payload.notes + " " + entry.payload.category).toLowerCase().includes(needle);
    return matchesType && matchesSearch;
  }), [entries, filter, search]);

  const weeklyChart = useMemo(() => Array.from({ length: 6 }, (_, index) => {
    const start = new Date(); start.setDate(start.getDate() - start.getDay() - (5 - index) * 7);
    const startKey = localDate(start), end = new Date(start); end.setDate(end.getDate() + 6);
    const endKey = localDate(end);
    const selected = entries.filter((entry) => entry.payload.type === "workout" && entry.payload.date >= startKey && entry.payload.date <= endKey);
    return { week: start.toLocaleDateString(undefined, { day: "numeric", month: "short" }), minutes: selected.reduce((sum, entry) => sum + entry.payload.durationMinutes, 0), sessions: selected.length };
  }), [entries]);
  const muscleExposure = useMemo(() => {
    const groups = new Map<string, { sessions: Set<string>; sets: number; lastDate: string; exercises: Set<string> }>();
    for (const entry of entries) {
      if (entry.payload.provider !== "lyfta") continue;
      const details = entry.payload.providerDetails as Record<string, unknown> | undefined;
      const exercises = Array.isArray(details?.exercises) ? details.exercises as any[] : [];
      for (const exercise of exercises) {
        const tags = [...new Set([
          ...(Array.isArray(exercise.targetMuscles) ? exercise.targetMuscles : []),
          ...(Array.isArray(exercise.bodyParts) ? exercise.bodyParts : []),
        ].filter((tag): tag is string => typeof tag === "string" && tag.length > 0))];
        for (const tag of tags) {
          const current = groups.get(tag) || { sessions: new Set<string>(), sets: 0, lastDate: "", exercises: new Set<string>() };
          current.sessions.add(entry.id);
          current.sets += Array.isArray(exercise.sets) ? exercise.sets.length : 0;
          current.lastDate = current.lastDate > entry.payload.date ? current.lastDate : entry.payload.date;
          if (exercise.name) current.exercises.add(String(exercise.name));
          groups.set(tag, current);
        }
      }
    }
    return Array.from(groups.entries()).map(([name, item]) => ({
      name, sessions: item.sessions.size, sets: item.sets, lastDate: item.lastDate,
      daysSinceLastLogged: Math.max(0, Math.floor((dateFromKey(today).getTime() - dateFromKey(item.lastDate).getTime()) / 86400000)),
      exercises: Array.from(item.exercises).slice(0, 4),
    })).sort((a, b) => b.sessions - a.sessions || b.sets - a.sets || a.name.localeCompare(b.name));
  }, [entries, today]);

  const lyftaExerciseCards = useMemo(() => {
    const map = new Map<string, {
      key: string; name: string; imageUrl: string | null; bodyParts: string[]; targetMuscles: string[];
      lastDate: string; sessions: Set<string>; progress: Array<{ date: string; bestWeight: number | null; bestReps: number | null; bestVolume: number | null; estimatedRm: number | null }>;
      progressWeightUnit: string;
    }>();
    for (const entry of entries) {
      if (entry.payload.provider !== "lyfta") continue;
      const details = entry.payload.providerDetails as Record<string, unknown> | undefined;
      const exercises = Array.isArray(details?.exercises) ? details.exercises as any[] : [];
      for (const exercise of exercises) {
        const name = String(exercise.name || "Exercise");
        const key = String(exercise.exerciseId || name).toLowerCase();
        const existing = map.get(key) || {
          key, name, imageUrl: null, bodyParts: [], targetMuscles: [], lastDate: "", sessions: new Set<string>(),
          progress: [], progressWeightUnit: String(exercise.progressWeightUnit || details?.weightUnit || ""),
        };
        if (isLyftaImageUrl(exercise.imageUrl)) existing.imageUrl = exercise.imageUrl;
        if (Array.isArray(exercise.bodyParts) && exercise.bodyParts.length) existing.bodyParts = exercise.bodyParts;
        if (Array.isArray(exercise.targetMuscles) && exercise.targetMuscles.length) existing.targetMuscles = exercise.targetMuscles;
        if (Array.isArray(exercise.progress) && exercise.progress.length) {
          existing.progress = exercise.progress.map((point: any) => ({
            date: String(point.date || ""),
            bestWeight: typeof point.bestWeight === "number" ? point.bestWeight : null,
            bestReps: typeof point.bestReps === "number" ? point.bestReps : null,
            bestVolume: typeof point.bestVolume === "number" ? point.bestVolume : null,
            estimatedRm: typeof point.estimatedRm === "number" ? point.estimatedRm : null,
          })).filter((point: any) => /^\\d{4}-\\d{2}-\\d{2}$/.test(point.date));
          existing.progressWeightUnit = String(exercise.progressWeightUnit || existing.progressWeightUnit || "");
        }
        existing.lastDate = existing.lastDate > entry.payload.date ? existing.lastDate : entry.payload.date;
        existing.sessions.add(entry.id);
        map.set(key, existing);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.lastDate.localeCompare(a.lastDate));
  }, [entries]);
  const selectedLyftaExercise = lyftaExerciseCards.find((exercise) => exercise.key === selectedLyftaExerciseId) || lyftaExerciseCards[0] || null;
  const selectedLyftaProgress = useMemo(() => (selectedLyftaExercise?.progress || [])
    .slice().sort((a, b) => a.date.localeCompare(b.date)), [selectedLyftaExercise]);
  const maxMuscleExposure = Math.max(1, ...muscleExposure.map((item) => item.sessions));
  const dailyChart = useMemo(() => Array.from({ length: 14 }, (_, index) => {
    const date = new Date(); date.setDate(date.getDate() - (13 - index));
    const key = localDate(date), selected = entries.filter((entry) => entry.payload.date === key);
    const sleepValues = selected.map((entry) => entry.payload.sleepQuality).filter((value): value is number => typeof value === "number");
    const energyValues = selected.map((entry) => entry.payload.energy).filter((value): value is number => typeof value === "number");
    return {
      day: date.toLocaleDateString(undefined, { day: "numeric", month: "short" }),
      sleep: sleepValues.length ? sleepValues.reduce((sum, value) => sum + value, 0) / sleepValues.length : null,
      energy: energyValues.length ? energyValues.reduce((sum, value) => sum + value, 0) / energyValues.length : null,
    };
  }), [entries]);
  const calendarCells = useMemo(() => {
    const offset = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
    const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    return Array.from({ length: Math.ceil((offset + count) / 7) * 7 }, (_, index) => {
      const day = index - offset + 1;
      return day < 1 || day > count ? null : localDate(new Date(month.getFullYear(), month.getMonth(), day));
    });
  }, [month]);

  async function saveEntry() {
    setSaving(true); setError(""); setNotice("");
    try {
      if (!form.date || !/^\d{4}-\d{2}-\d{2}$/.test(form.date)) throw new Error("Choose a valid date.");
      const title = form.type === "rest" ? "Rest / recovery" : form.title.trim();
      if (!title) throw new Error("Add an activity name.");
      const payload: ForgePayload = {
        date: form.date, type: form.type, category: form.type === "rest" ? "rest" : form.category,
        durationMinutes: form.type === "rest" ? 0 : numberInRange(form.duration, 0, 1440),
        volumeKg: form.type === "workout" && form.category === "strength" && form.volume ? numberInRange(form.volume, 0, 1000000) : undefined,
        distanceKm: form.type === "workout" && form.category === "cardio" && form.distance ? numberInRange(form.distance, 0, 10000) : undefined,
        sleepQuality: numberInRange(form.sleep, 1, 10), energy: numberInRange(form.energy, 1, 10),
        notes: form.notes.trim().slice(0, 1200), source: "manual",
      };
      const response = await fetch("/api/nexus/projects", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ module: "forge", name: title.slice(0, 120), summary: payload.date + " · " + payload.category + " · " + payload.durationMinutes + " min", payload }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save the entry.");
      setNotice("Entry saved to your private NEXUS account.");
      setForm({ date: localDate(), type: "workout", title: "", category: "strength", duration: "", volume: "", distance: "", sleep: "7", energy: "7", notes: "" });
      setView("overview"); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save the entry."); }
    finally { setSaving(false); }
  }

  async function deleteEntry(entry: ForgeEntry) {
    if (!window.confirm("Delete this activity entry?")) return;
    const response = await fetch("/api/nexus/projects?id=" + encodeURIComponent(entry.id), { method: "DELETE" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) { setError(data.error || "Could not delete the entry."); return; }
    setEntries((current) => current.filter((item) => item.id !== entry.id));
  }

  function exportData() {
    const blob = new Blob([JSON.stringify({ app: "Forge", version: 1, exportedAt: new Date().toISOString(), entries: entries.map((entry) => ({ name: entry.name, payload: entry.payload })) }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob), anchor = document.createElement("a");
    anchor.href = url; anchor.download = "forge-activity-backup.json"; anchor.click(); URL.revokeObjectURL(url);
  }
  async function importData(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; event.target.value = ""; if (!file) return;
    setBusy("import"); setError(""); setNotice("");
    try {
      const parsed = JSON.parse(await file.text());
      let source: Array<{ name?: unknown; payload?: unknown }>;
      if (Array.isArray(parsed.workouts)) {
        source = parsed.workouts.map((workout: any) => ({
          name: String(workout.title || "Imported activity"),
          payload: {
            date: String(workout.date || ""),
            type: workout.type === "rest" ? "rest" : "workout",
            category: workout.type === "rest" ? "rest" : (["strength", "cardio", "hybrid", "other"].includes(workout.category) ? workout.category : "other"),
            durationMinutes: Number(workout.duration) || 0,
            volumeKg: workout.category === "strength" && Number(workout.volume) ? Number(workout.volume) : undefined,
            distanceKm: workout.category === "cardio" && Number(workout.volume) ? Number(workout.volume) : undefined,
            sleepQuality: Math.max(1, Math.min(10, Number(workout.sleep) || 7)),
            energy: Math.max(1, Math.min(10, 11 - (Number(workout.fatigue) || 5))),
            notes: String(workout.notes || ""), source: "import",
          },
        }));
      } else source = Array.isArray(parsed) ? parsed : parsed.entries;
      if (!Array.isArray(source) || source.length > 100) throw new Error("Choose a Forge backup with up to 100 entries.");
      let imported = 0;
      for (const row of source) {
        if (!validPayload(row?.payload)) continue;
        const payload = { ...row.payload, source: "import" };
        const response = await fetch("/api/nexus/projects", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ module: "forge", name: String(row.name || "Imported activity").slice(0, 120), summary: payload.date + " · imported", payload }),
        });
        if (!response.ok) throw new Error("Import stopped after " + imported + " entries.");
        imported += 1;
      }
      setNotice("Imported " + imported + " entries."); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not import this file."); }
    finally { setBusy(""); }
  }

  async function generateReflection() {
    setBusy("ai"); setError(""); setReflection(""); setNotice("");
    try {
      let context = entries.slice(0, 12).map((entry) => {
        const details = entry.payload.providerDetails as Record<string, unknown> | undefined;
        const exercises = Array.isArray(details?.exercises) ? (details.exercises as any[]).slice(0, 5).map((exercise) => ({
          name: String(exercise.name || "Exercise").slice(0, 80),
          bodyParts: Array.isArray(exercise.bodyParts) ? exercise.bodyParts.slice(0, 8) : [],
          targetMuscles: Array.isArray(exercise.targetMuscles) ? exercise.targetMuscles.slice(0, 8) : [],
          progressWeightUnit: String(exercise.progressWeightUnit || ""),
          progress: (Array.isArray(exercise.progress) ? exercise.progress : []).slice(-6).map((point: any) => ({
            date: point.date || null, bestWeight: point.bestWeight ?? null,
            bestReps: point.bestReps ?? null, bestVolume: point.bestVolume ?? null,
          })),
          sets: (Array.isArray(exercise.sets) ? exercise.sets : []).slice(0, 4).map((set: any) => ({
            weight: set.weight ?? null, reps: set.reps ?? null, rir: set.rir ?? null,
            completed: set.completed ?? null,
          })),
        })) : [];
        return {
          date: entry.payload.date, type: entry.payload.type, category: entry.payload.category,
          provider: entry.payload.provider || "manual", durationMinutes: entry.payload.durationMinutes,
          sleepQuality: entry.payload.sleepQuality, energy: entry.payload.energy,
          notes: String(entry.payload.notes || "").slice(0, 240), exercises,
        };
      });
      if (!context.length) throw new Error("Sync Lyfta history or log an activity first.");
      // The AI endpoint caps messages at 20,000 characters. Keep a safe margin.
      while (context.length > 1 && JSON.stringify(context).length > 14_000) context = context.slice(0, -1);
      const contextJson = JSON.stringify(context);
      const response = await fetch("/api/ai/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: "auto", agentId: "researcher", useCase: "Forge activity journal reflection",
          messages: [{ role: "user", content:
            "Act as a cautious activity-log analyst, not a medical professional or personal trainer. Use only the supplied records. Report activity consistency, rest-day entries, Lyfta exercise imagery availability, body-part/target-muscle exposure, and exercise-history trends only when the same exercise and comparable units have enough records. Distinguish recorded training from biological recovery: Lyfta's documented API provides workouts, sets, exercise images, body-part and target-muscle tags, and best-set progress, but no validated injury-healing or muscle-recovery status. Never estimate healing percentage, diagnose, assign medical readiness, prescribe workouts or training intensity, recommend adding weight/sets/reps, or tell the user to train through pain. Do not discuss body appearance, calories, or weight loss. If asked about changing load or exercising around pain, explain that the app cannot clear a load increase and suggest review with a qualified coach or trusted adult; symptoms or injury warrant healthcare guidance. Keep the answer calm and specific. Label missing data. Data: " + contextJson
          }],
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.configured) throw new Error(data.error || data.content || "No configured AI provider responded.");
      setReflection(String(data.content || "No reflection returned."));
      setNotice("AI reflection generated using " + (data.provider || "your configured provider") + ".");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not generate a reflection."); }
    finally { setBusy(""); }
  }
  async function emailReport() {
    setBusy("email"); setError(""); setNotice("");
    try {
      const response = await fetch("/api/forge/report", { method: "POST" }), data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not send the report.");
      setNotice("Report accepted by " + data.provider + " and addressed to your NEXUS account email.");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not send the report."); }
    finally { setBusy(""); }
  }


  async function saveLyftaKey() {
    if (!lyftaApiKey.trim()) { setError("Paste your Lyfta API key first."); return; }
    setConnectionBusy("lyfta-save"); setError(""); setNotice(""); setSyncSummary("");
    try {
      const response = await fetch("/api/forge/lyfta/connect", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey: lyftaApiKey.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not connect Lyfta.");
      setLyftaApiKey("");
      setNotice("Lyfta key validated and stored securely. Importing your workout history now…");
      await refreshConnections();
      await syncLyfta(1);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not connect Lyfta."); }
    finally { setConnectionBusy(""); }
  }
  async function syncLyfta(startPage = lyftaPage) {
    setConnectionBusy("lyfta-sync"); setError(""); setNotice("");
    let page = startPage;
    let imported = 0;
    let skipped = 0;
    let updated = 0;
    let received = 0;
    let pageCount = 0;
    let hasMore = true;
    let totalRecords = 0;
    const maxPagesPerRun = 20;
    try {
      while (hasMore && pageCount < maxPagesPerRun) {
        const response = await fetch("/api/forge/lyfta/sync", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ page }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Lyfta sync failed.");
        imported += Number(data.imported || 0);
        skipped += Number(data.skipped || 0);
        updated += Number(data.updated || 0);
        received += Number(data.received || 0);
        totalRecords = Number(data.totalRecords || totalRecords);
        pageCount += 1;
        hasMore = Boolean(data.hasMore);
        page = Number(data.nextPage || 1);
        setLyftaPage(hasMore ? page : 1);
        setSyncSummary("Lyfta import in progress · page " + data.page + " of " + data.totalPages + " · " + imported + " new · " + updated + " existing workouts enriched with images and muscle tags.");
      }
      await refresh();
      if (received === 0 && totalRecords === 0) {
        setSyncSummary("Lyfta is connected, but the API returned no workouts for this account. Check that the connected Lyfta account contains saved workouts.");
        setNotice("Lyfta connection is valid; no workout records were returned.");
      } else if (hasMore) {
        setSyncSummary("Imported " + imported + " new Lyfta workouts and enriched " + updated + " existing entries across " + pageCount + " pages. More history remains; continue from page " + page + ".");
        setNotice("Partial Lyfta history import completed. Continue the sync to load older workouts.");
        setView("activity");
      } else {
        setSyncSummary("Lyfta history sync complete · " + received + " records received · " + imported + " new workouts imported · " + updated + " existing workouts enriched with image/muscle metadata · " + skipped + " already present · " + totalRecords + " total records reported by Lyfta.");
        setNotice("Lyfta history imported. Open Progress to see the body-part and exercise trends.");
        setView("activity");
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : "Lyfta sync failed.";
      setError(message);
      if (imported > 0) setNotice("A partial Lyfta import was saved (" + imported + " new workouts). You can continue syncing.");
    } finally { setConnectionBusy(""); }
  }
  async function disconnectLyfta() {
    setConnectionBusy("lyfta-disconnect"); setError(""); setNotice("");
    try {
      const response = await fetch("/api/forge/lyfta/disconnect", { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not disconnect Lyfta.");
      setLyftaPage(1);
      setNotice("Lyfta disconnected. Previously imported activities remain in Forge.");
      await refreshConnections();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not disconnect Lyfta."); }
    finally { setConnectionBusy(""); }
  }
  function connectStrava() {
    window.location.assign("/api/forge/strava/connect");
  }
  async function syncStrava() {
    setConnectionBusy("strava-sync"); setError(""); setNotice("");
    try {
      const response = await fetch("/api/forge/strava/sync", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ page: stravaPage }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Strava sync failed.");
      setStravaPage(Number(data.nextPage || 1));
      setSyncSummary("Strava page " + data.page + ": imported " + data.imported + ", already present or skipped " + data.skipped + ".");
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Strava sync failed."); }
    finally { setConnectionBusy(""); }
  }
  async function disconnectStrava() {
    setConnectionBusy("strava-disconnect"); setError(""); setNotice("");
    try {
      const response = await fetch("/api/forge/strava/disconnect", { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not disconnect Strava.");
      setStravaPage(1);
      setNotice(data.remotelyRevoked
        ? "Strava disconnected and access revoked."
        : "The Strava link was removed from NEXUS. Remote revocation could not be confirmed; you can also remove NEXUS in Strava's connected-app settings.");
      await refreshConnections();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not disconnect Strava."); }
    finally { setConnectionBusy(""); }
  }

  const nav: { id: View; label: string; icon: typeof Activity }[] = [
    { id: "overview", label: "Overview", icon: Activity }, { id: "activity", label: "Activity", icon: Dumbbell },
    { id: "progress", label: "Progress", icon: BarChart3 }, { id: "calendar", label: "Calendar", icon: CalendarDays },
    { id: "log", label: "Log entry", icon: Plus }, { id: "connections", label: "Connections", icon: HeartPulse },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6 animate-enter">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Link href="/dashboard/apps" className="text-xs text-slate-500 hover:text-emerald-200">← All mini-apps</Link>
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-emerald-300">Fitness & activity journal · NEXUS workbench</p>
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">FORGE <span className="text-lg font-medium text-emerald-300">Fitness Intelligence</span></h1>
          <p className="max-w-3xl text-sm leading-6 text-slate-400">Connect Strava and Lyfta, or log activities, rest and Samsung Watch check-ins manually. Your records stay in your signed-in NEXUS account.</p>
        </div>
        <div className="flex flex-wrap gap-2"><button className={secondary} onClick={() => void refresh()} disabled={loading}><RefreshCw className={"h-4 w-4 " + (loading ? "animate-spin" : "")} />Refresh</button><button className={primary} onClick={() => setView("log")}><Plus className="h-4 w-4" />Log entry</button></div>
      </div>
      <nav className="flex gap-1 overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60 p-1">
        {nav.map((item) => { const Icon = item.icon; return <button key={item.id} onClick={() => setView(item.id)} className={"inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition " + (view === item.id ? "bg-emerald-300/10 text-emerald-100" : "text-slate-500 hover:text-white")}><Icon className="h-3.5 w-3.5" />{item.label}</button>; })}
      </nav>
      {error && <div role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/5 px-4 py-3 text-sm text-rose-200">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-emerald-400/20 bg-emerald-400/5 px-4 py-3 text-sm text-emerald-200">{notice}</div>}
      {loading && <div className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Loading your private Forge records…</div>}

      {view === "overview" && <>
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Logged sessions · 7 days", value: last7.filter((entry) => entry.payload.type === "workout").length, note: "Entries you recorded" },
            { label: "Active minutes · 7 days", value: weeklyMinutes, note: "From manual and imported logs" },
            { label: "Rest entries · 7 days", value: last7.filter((entry) => entry.payload.type === "rest").length, note: "Days marked for rest" },
            { label: "Days with a check-in", value: daysLogged, note: "Out of the last 7 days" },
          ].map((card) => <article key={card.label} className={panel}><p className="text-[10px] uppercase tracking-[0.16em] text-slate-500">{card.label}</p><p className="mt-2 text-3xl font-bold tabular-nums text-white">{loading ? "—" : card.value}</p><p className="mt-1 text-xs text-slate-500">{card.note}</p></article>)}
        </section>
        <section className="grid gap-4 xl:grid-cols-[1.15fr_.85fr]">
          <article className={panel + " bg-gradient-to-br from-emerald-400/10 via-cyan-400/5 to-transparent"}>
            <div className="flex items-center gap-2 text-emerald-200"><HeartPulse className="h-4 w-4" /><p className="text-xs font-semibold uppercase tracking-[0.16em]">Weekly check-in snapshot</p></div>
            <div className="mt-4 grid grid-cols-2 gap-4"><div><p className="text-xs text-slate-500">Average sleep rating</p><p className="mt-1 text-3xl font-semibold text-white">{avgSleep}<span className="ml-1 text-sm font-normal text-slate-500">/ 10</span></p></div><div><p className="text-xs text-slate-500">Average energy rating</p><p className="mt-1 text-3xl font-semibold text-white">{avgEnergy}<span className="ml-1 text-sm font-normal text-slate-500">/ 10</span></p></div></div>
            <p className="mt-4 max-w-2xl text-xs leading-5 text-slate-400">These are averages of your own check-ins, not a medical or recovery score. Use them as journal context, not as a rule for whether you should exercise.</p>
          </article>
          <article className={panel}>
            <div className="flex items-center justify-between gap-2"><h2 className="font-semibold text-white">NEXUS AI training insights</h2><Sparkles className="h-4 w-4 text-cyan-200" /></div>
            <p className="mt-2 text-xs leading-5 text-slate-400">Analyses Lyfta exercise records, tagged muscle groups, training consistency and your own check-ins. It cannot measure injury healing or clear you to increase a weight. Your entries are sent to the configured AI provider only when you press the button.</p>
            <button className={primary + " mt-4"} onClick={() => void generateReflection()} disabled={busy !== "" || entries.length === 0}><Sparkles className="h-4 w-4" />{busy === "ai" ? "Analysing…" : "Analyse training logs"}</button>
            {reflection && <div className="mt-4 max-h-72 overflow-auto whitespace-pre-wrap rounded-xl border border-slate-700 bg-slate-950/70 p-3 text-xs leading-5 text-slate-300">{reflection}</div>}
          </article>
        </section>
        <section className="grid gap-4 xl:grid-cols-2">
          <article className={panel}><div className="mb-4 flex items-center justify-between"><h2 className="font-semibold text-white">Activity minutes · 6 weeks</h2><BarChart3 className="h-4 w-4 text-emerald-300" /></div><div className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={weeklyChart}><CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="week" stroke="#64748b" tick={{ fontSize: 11 }} /><YAxis stroke="#64748b" tick={{ fontSize: 11 }} /><Tooltip contentStyle={{ background: "#0b1220", border: "1px solid #334155", borderRadius: 12 }} /><Bar dataKey="minutes" name="Minutes" fill="#34d399" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div></article>
          <article className={panel}><div className="mb-4 flex items-center justify-between"><h2 className="font-semibold text-white">Sleep & energy · 14 days</h2><HeartPulse className="h-4 w-4 text-cyan-300" /></div><div className="h-64"><ResponsiveContainer width="100%" height="100%"><LineChart data={dailyChart}><CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="day" stroke="#64748b" tick={{ fontSize: 10 }} /><YAxis domain={[0, 10]} stroke="#64748b" tick={{ fontSize: 11 }} /><Tooltip contentStyle={{ background: "#0b1220", border: "1px solid #334155", borderRadius: 12 }} /><Line type="monotone" dataKey="sleep" name="Sleep rating" stroke="#22d3ee" strokeWidth={2} connectNulls dot={false} /><Line type="monotone" dataKey="energy" name="Energy rating" stroke="#a78bfa" strokeWidth={2} connectNulls dot={false} /></LineChart></ResponsiveContainer></div></article>
        </section>
        <section className={panel}><div className="mb-4 flex items-center justify-between gap-2"><h2 className="font-semibold text-white">Recent activity</h2><button className="text-xs text-emerald-200 hover:underline" onClick={() => setView("activity")}>View all →</button></div>
          {recent.length ? <div className="divide-y divide-slate-800">{recent.map((entry) => <div key={entry.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="truncate text-sm font-medium text-slate-100">{entry.payload.type === "rest" ? "Rest / recovery" : entry.name}</p><p className="mt-1 text-[11px] text-slate-500">{prettyDate(entry.payload.date)} · {entry.payload.category}</p></div><span className="shrink-0 text-xs text-slate-400">{entry.payload.durationMinutes ? entry.payload.durationMinutes + " min" : entry.payload.type === "rest" ? "Rest" : "Logged"}</span></div>)}</div> : <p className="text-sm text-slate-500">No activity entries yet. Add your first manual check-in.</p>}
        </section>
      </>}

      {view === "log" && <section className={panel + " mx-auto max-w-3xl"}>
        <div className="mb-5"><h2 className="text-xl font-semibold text-white">Log activity or rest</h2><p className="mt-1 text-xs text-slate-500">Enter Samsung Watch sleep information manually. Forge does not connect to the watch over Bluetooth.</p></div>
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs text-slate-400">Entry type<select className={field + " mt-1"} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as "workout" | "rest" })}><option value="workout">Activity / workout</option><option value="rest">Rest / recovery day</option></select></label><label className="text-xs text-slate-400">Date<input type="date" className={field + " mt-1"} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label></div>
          {form.type === "workout" && <>
            <label className="block text-xs text-slate-400">Activity name<input className={field + " mt-1"} maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Football practice, cycling, strength session" /></label>
            <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs text-slate-400">Category<select className={field + " mt-1"} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as ForgePayload["category"] })}><option value="strength">Strength</option><option value="cardio">Cardio / running</option><option value="hybrid">Hybrid</option><option value="other">Other sport / activity</option></select></label><label className="text-xs text-slate-400">Duration (minutes)<input type="number" min="0" max="1440" className={field + " mt-1"} value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} placeholder="Optional" /></label></div>
            {form.category === "strength" && <label className="block text-xs text-slate-400">Session volume (kg, optional)<input type="number" min="0" max="1000000" className={field + " mt-1"} value={form.volume} onChange={(e) => setForm({ ...form, volume: e.target.value })} placeholder="Optional" /></label>}
            {form.category === "cardio" && <label className="block text-xs text-slate-400">Distance (km, optional)<input type="number" min="0" max="10000" step="0.1" className={field + " mt-1"} value={form.distance} onChange={(e) => setForm({ ...form, distance: e.target.value })} placeholder="Optional" /></label>}
          </>}
          <div className="grid gap-4 sm:grid-cols-2"><label className="text-xs text-slate-400">Sleep quality · self rating <span className="block text-slate-600">1 = low · 10 = high</span><input type="range" min="1" max="10" className="mt-3 w-full accent-cyan-400" value={form.sleep} onChange={(e) => setForm({ ...form, sleep: e.target.value })} /><span className="text-sm font-semibold text-cyan-200">{form.sleep}/10</span></label><label className="text-xs text-slate-400">Energy · self rating <span className="block text-slate-600">1 = low · 10 = high</span><input type="range" min="1" max="10" className="mt-3 w-full accent-emerald-400" value={form.energy} onChange={(e) => setForm({ ...form, energy: e.target.value })} /><span className="text-sm font-semibold text-emerald-200">{form.energy}/10</span></label></div>
          <label className="block text-xs text-slate-400">Notes (optional)<textarea className={field + " mt-1 min-h-24"} maxLength={1200} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Anything you want to remember about this day…" /></label>
          <button className={primary + " w-full"} onClick={() => void saveEntry()} disabled={saving}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}{saving ? "Saving…" : "Save entry"}</button>
        </div>
      </section>}

      {view === "activity" && <section className={panel}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold text-white">Activity history</h2><p className="mt-1 text-xs text-slate-500">{entries.length} saved entries · newest first</p></div><div className="flex flex-wrap gap-2"><select className={field + " w-auto"} value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}><option value="all">All entries</option><option value="workout">Activities</option><option value="rest">Rest days</option></select><input className={field + " w-40"} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search…" /></div></div>
        <div className="divide-y divide-slate-800">{visibleEntries.map((entry) => <article key={entry.id} className="py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="font-medium text-slate-100">{entry.payload.type === "rest" ? "Rest / recovery" : entry.name}</p>{entry.payload.provider && <span className="rounded border border-cyan-400/20 bg-cyan-400/5 px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-cyan-200">Synced · {entry.payload.provider}</span>}</div><p className="mt-1 text-xs text-slate-500">{prettyDate(entry.payload.date)} · {entry.payload.category} · sleep {entry.payload.sleepQuality == null ? "not logged" : entry.payload.sleepQuality + "/10"} · energy {entry.payload.energy == null ? "not logged" : entry.payload.energy + "/10"}</p>{entry.payload.notes && <p className="mt-1 break-words text-xs text-slate-400">{entry.payload.notes}</p>}</div>
            <div className="flex items-center gap-3"><div className="text-right text-xs text-slate-400">{entry.payload.durationMinutes ? entry.payload.durationMinutes + " min" : "—"}{entry.payload.volumeKg ? <p>{entry.payload.volumeKg} kg</p> : null}{entry.payload.distanceKm ? <p>{entry.payload.distanceKm} km</p> : null}</div><button title="Delete entry" aria-label="Delete entry" className="rounded-lg p-2 text-slate-600 hover:bg-rose-400/10 hover:text-rose-300" onClick={() => void deleteEntry(entry)}><Trash2 className="h-4 w-4" /></button></div>
          </div>
          {entry.payload.provider === "lyfta" && Array.isArray(entry.payload.providerDetails?.exercises) && <details className="mt-3 rounded-xl border border-slate-800 bg-slate-950/40 p-3"><summary className="cursor-pointer text-xs font-medium text-cyan-200">View exercise, image and set breakdown</summary><div className="mt-3 space-y-3">{(entry.payload.providerDetails.exercises as Array<{ name?: string; imageUrl?: string | null; bodyParts?: string[]; targetMuscles?: string[]; sets?: Array<{ reps?: string | null; weight?: string | null; duration?: string | null; distance?: string | null; completed?: boolean | null }> }>).map((exercise, exerciseIndex) => <div key={exerciseIndex} className="flex gap-3"><div className="min-w-0 flex-1"><p className="text-xs font-semibold text-slate-200">{exercise.name || "Exercise"}</p>{isLyftaImageUrl(exercise.imageUrl) && <Image src={exercise.imageUrl} alt={exercise.name || "Lyfta exercise"} width={84} height={84} unoptimized className="mt-2 h-20 w-20 rounded-lg bg-slate-900 object-contain" />}{((exercise.bodyParts?.length || 0) + (exercise.targetMuscles?.length || 0) > 0) && <p className="mt-1 text-[10px] text-cyan-200/80">{[...(exercise.bodyParts || []), ...(exercise.targetMuscles || [])].join(" · ")}</p>}<div className="mt-1 flex flex-wrap gap-1.5">{(exercise.sets || []).map((set, setIndex) => <span key={setIndex} className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] text-slate-300">Set {setIndex + 1}: {[set.weight ? set.weight + " " + String(entry.payload.providerDetails?.weightUnit || "") : "", set.reps ? set.reps + " reps" : "", set.duration ? set.duration : "", set.distance ? set.distance : ""].filter(Boolean).join(" × ") || "Recorded"}{set.completed === true ? " · done" : ""}</span>)}</div></div></div>)}</div></details>}
        </article>)}</div>
        {!visibleEntries.length && <p className="py-8 text-center text-sm text-slate-500">No matching entries.</p>}
      </section>}

      {view === "progress" && <section className="grid gap-4 xl:grid-cols-2">
        <article className={panel}><h2 className="mb-4 font-semibold text-white">Weekly activity minutes</h2><div className="h-72"><ResponsiveContainer width="100%" height="100%"><BarChart data={weeklyChart}><CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="week" stroke="#64748b" /><YAxis stroke="#64748b" /><Tooltip contentStyle={{ background: "#0b1220", border: "1px solid #334155", borderRadius: 12 }} /><Bar dataKey="minutes" name="Minutes" fill="#34d399" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div></article>
        <article className={panel}><h2 className="mb-4 font-semibold text-white">Logged sessions per week</h2><div className="h-72"><ResponsiveContainer width="100%" height="100%"><LineChart data={weeklyChart}><CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="week" stroke="#64748b" /><YAxis allowDecimals={false} stroke="#64748b" /><Tooltip contentStyle={{ background: "#0b1220", border: "1px solid #334155", borderRadius: 12 }} /><Line dataKey="sessions" name="Sessions" stroke="#22d3ee" strokeWidth={2.5} dot={{ r: 3 }} /></LineChart></ResponsiveContainer></div></article>
        <article className={panel + " xl:col-span-2"}><h2 className="mb-3 font-semibold text-white">Journal totals</h2><div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[{ label: "Activities", value: workouts.length }, { label: "Rest entries", value: rests.length }, { label: "Logged minutes", value: workouts.reduce((sum, item) => sum + item.payload.durationMinutes, 0) }, { label: "Total entries", value: entries.length }].map((item) => <div key={item.label} className="rounded-xl border border-slate-800 bg-slate-950/50 p-3"><p className="text-[10px] uppercase tracking-wider text-slate-500">{item.label}</p><p className="mt-1 text-2xl font-semibold text-white">{item.value}</p></div>)}</div></article>
        <article className={panel + " xl:col-span-2"}>
          <div className="mb-4"><h2 className="font-semibold text-white">Lyfta body-part and muscle exposure</h2><p className="mt-1 text-xs leading-5 text-slate-500">Counts Lyfta-tagged body areas and target muscles, sessions, sets and time since the last recorded session. Time since exposure is not a healing, recovery or readiness score.</p></div>
          {muscleExposure.length ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{muscleExposure.map((item) => <div key={item.name} className="rounded-xl border border-slate-800 bg-slate-950/50 p-3"><p className="font-medium text-slate-100">{item.name}</p><div className="mt-2 flex gap-4 text-xs text-slate-400"><span>{item.sessions} sessions</span><span>{item.sets} sets logged</span></div><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-cyan-400/80" style={{ width: Math.max(8, Math.round(item.sessions / maxMuscleExposure * 100)) + "%" }} /></div><p className="mt-1 text-[10px] text-slate-500">Last logged: {prettyDate(item.lastDate)} · {item.daysSinceLastLogged} day(s) since session</p>{item.exercises.length > 0 && <p className="mt-2 text-[10px] text-slate-500">{item.exercises.join(" · ")}</p>}</div>)}</div> : <p className="rounded-xl border border-slate-800 bg-slate-950/40 p-4 text-sm text-slate-400">No Lyfta muscle tags are available yet. Sync Lyfta workout history; areas appear when Lyfta provides exercise metadata.</p>}
          <p className="mt-3 text-[10px] leading-4 text-slate-500">Lyfta’s documented API does not provide a validated injury-healing or muscle-recovery status. This view only summarizes recorded exercise history and calendar gaps.</p>
          <div className="mt-6 border-t border-slate-800 pt-5">
            <div className="mb-3"><h3 className="font-semibold text-white">Exercise performance history</h3><p className="mt-1 text-xs text-slate-500">Lyfta best-set history by date. This tracks recorded performance, not recovery or a recommendation to increase weight.</p></div>
            {lyftaExerciseCards.length ? <>
              <label className="mb-3 block max-w-md text-xs text-slate-400">Exercise<select className={field + " mt-1"} value={selectedLyftaExercise?.key || ""} onChange={(event) => setSelectedLyftaExerciseId(event.target.value)}>{lyftaExerciseCards.map((exercise) => <option key={exercise.key} value={exercise.key}>{exercise.name}</option>)}</select></label>
              {selectedLyftaExercise && selectedLyftaProgress.length ? <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-3">
                  <p className="mb-3 text-xs font-medium text-slate-300">Best set weight · {selectedLyftaExercise.progressWeightUnit || "unit not returned"}</p>
                  <div className="h-56"><ResponsiveContainer width="100%" height="100%"><LineChart data={selectedLyftaProgress}><CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="date" stroke="#64748b" tick={{ fontSize: 9 }} /><YAxis stroke="#64748b" tick={{ fontSize: 10 }} /><Tooltip contentStyle={{ background: "#0b1220", border: "1px solid #334155", borderRadius: 12 }} /><Line type="monotone" dataKey="bestWeight" name="Best set weight" stroke="#22d3ee" strokeWidth={2.5} connectNulls dot={{ r: 3 }} /></LineChart></ResponsiveContainer></div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-3">
                  <p className="mb-3 text-xs font-medium text-slate-300">Best set reps by date</p>
                  <div className="h-56"><ResponsiveContainer width="100%" height="100%"><LineChart data={selectedLyftaProgress}><CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="date" stroke="#64748b" tick={{ fontSize: 9 }} /><YAxis stroke="#64748b" tick={{ fontSize: 10 }} /><Tooltip contentStyle={{ background: "#0b1220", border: "1px solid #334155", borderRadius: 12 }} /><Line type="monotone" dataKey="bestReps" name="Best set reps" stroke="#a78bfa" strokeWidth={2.5} connectNulls dot={{ r: 3 }} /></LineChart></ResponsiveContainer></div>
                </div>
              </div> : <p className="rounded-xl border border-slate-800 bg-slate-950/40 p-4 text-sm text-slate-400">No dated best-set progress was returned for this exercise yet. Re-sync Lyfta to refresh progress records.</p>}
            </> : <p className="rounded-xl border border-slate-800 bg-slate-950/40 p-4 text-sm text-slate-400">No Lyfta exercises available yet.</p>}
          </div>
          <div className="mt-6 border-t border-slate-800 pt-5">
            <div className="mb-3"><h3 className="font-semibold text-white">Lyfta exercise images</h3><p className="mt-1 text-xs text-slate-500">Images and body-part labels are taken from the exercise data returned by Lyfta.</p></div>
            {lyftaExerciseCards.length ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{lyftaExerciseCards.map((exercise) => <div key={exercise.key} className="flex gap-3 rounded-xl border border-slate-800 bg-slate-950/50 p-3">{exercise.imageUrl ? <Image src={exercise.imageUrl} alt={exercise.name + " exercise demonstration"} width={92} height={92} unoptimized className="h-[92px] w-[92px] shrink-0 rounded-lg bg-slate-900 object-contain" /> : <div className="flex h-[92px] w-[92px] shrink-0 items-center justify-center rounded-lg bg-slate-900 text-[10px] text-slate-600">No image</div>}<div className="min-w-0"><p className="text-sm font-medium text-slate-100">{exercise.name}</p><p className="mt-1 text-[10px] text-slate-400">{[...exercise.bodyParts, ...exercise.targetMuscles].join(" · ") || "Muscle tags not returned"}</p><p className="mt-1 text-[10px] text-slate-500">{exercise.sessions.size} session(s) · last logged {prettyDate(exercise.lastDate)}</p></div></div>)}</div> : <p className="rounded-xl border border-slate-800 bg-slate-950/40 p-4 text-sm text-slate-400">No Lyfta exercise cards yet. Sync workouts to load exercise images and metadata.</p>}
          </div>
        </article>
      </section>}

      {view === "calendar" && <section className={panel}>
        <div className="mb-5 flex items-center justify-between gap-3"><div><h2 className="text-lg font-semibold text-white">Activity calendar</h2><p className="mt-1 text-xs text-slate-500">Select a day to start a log for that date.</p></div><div className="flex items-center gap-2"><button aria-label="Previous month" className={secondary} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft className="h-4 w-4" /></button><span className="min-w-32 text-center text-sm font-medium text-slate-200">{month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</span><button aria-label="Next month" className={secondary} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight className="h-4 w-4" /></button></div></div>
        <div className="grid grid-cols-7 gap-1.5">{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <div key={day} className="pb-2 text-center text-[10px] font-semibold uppercase tracking-wider text-slate-600">{day}</div>)}{calendarCells.map((key, index) => {
          if (!key) return <div key={"empty-" + index} className="min-h-20 rounded-lg bg-slate-950/20 sm:min-h-24" />;
          const dayEntries = entries.filter((entry) => entry.payload.date === key);
          return <button key={key} onClick={() => { setForm((current) => ({ ...current, date: key })); setView("log"); }} className="min-h-20 rounded-lg border border-slate-800 bg-slate-950/40 p-2 text-left transition hover:border-emerald-400/30 sm:min-h-24"><span className={"text-xs " + (key === today ? "font-bold text-emerald-200" : "text-slate-400")}>{dateFromKey(key).getDate()}</span>{dayEntries.slice(0, 2).map((entry) => <span key={entry.id} className={"mt-1 block truncate rounded px-1 py-0.5 text-[9px] " + (entry.payload.type === "rest" ? "bg-cyan-400/10 text-cyan-200" : "bg-emerald-400/10 text-emerald-200")}>{entry.payload.type === "rest" ? "Rest" : entry.name}</span>)}{dayEntries.length > 2 && <span className="text-[9px] text-slate-500">+{dayEntries.length - 2} more</span>}</button>;
        })}</div>
      </section>}

      {view === "connections" && <>
        <section className="grid gap-4 xl:grid-cols-2">
          <article className={panel}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3"><div className="rounded-xl bg-orange-400/10 p-3 text-orange-200"><Activity className="h-5 w-5" /></div><div><h2 className="font-semibold text-white">Strava</h2><p className="text-xs text-slate-500">OAuth · activities · automatic token refresh</p></div></div>
              {connections?.strava.connected ? <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-[10px] text-emerald-200"><CheckCircle2 className="h-3 w-3" />Connected</span> : <span className="text-[10px] text-slate-500">Not connected</span>}
            </div>
            {connectionsLoading ? <p className="mt-4 text-xs text-slate-500">Checking connection…</p> : <>
              {connections?.strava.connected && <p className="mt-4 text-xs text-slate-400">Connected account: <span className="text-slate-200">{connections.strava.displayName || "Strava athlete"}</span>{connections.strava.athleteId ? " · ID " + connections.strava.athleteId : ""}</p>}
              {!connections?.strava.configured && <div className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/5 p-3 text-xs leading-5 text-amber-100">Strava application credentials are not set on the NEXUS server. Add <code>STRAVA_CLIENT_ID</code>, <code>STRAVA_CLIENT_SECRET</code> and <code>STRAVA_REDIRECT_URI</code> in Vercel. Callback URL: <span className="break-all">https://nexusai-three-mauve.vercel.app/api/forge/strava/callback</span></div>}
              <p className="mt-3 text-xs leading-5 text-slate-400">Authorize read access to your activities. Forge imports up to 100 activities per page from the last 12 months. Re-syncing skips activities already imported.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {!connections?.strava.connected
                  ? <button className={primary} onClick={connectStrava} disabled={!connections?.strava.configured}><ExternalLink className="h-4 w-4" />Connect Strava</button>
                  : <><button className={primary} onClick={() => void syncStrava()} disabled={connectionBusy !== ""}><RefreshCw className={"h-4 w-4 " + (connectionBusy === "strava-sync" ? "animate-spin" : "")} />{connectionBusy === "strava-sync" ? "Syncing…" : (stravaPage > 1 ? "Sync next page · " + stravaPage : "Sync Strava activities")}</button><button className={secondary} onClick={() => void disconnectStrava()} disabled={connectionBusy !== ""}><Unplug className="h-4 w-4" />Disconnect</button></>}
              </div>
            </>}
          </article>

          <article className={panel}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3"><div className="rounded-xl bg-violet-400/10 p-3 text-violet-200"><Dumbbell className="h-5 w-5" /></div><div><h2 className="font-semibold text-white">Lyfta</h2><p className="text-xs text-slate-500">API key · workout, exercise and set sync</p></div></div>
              {connections?.lyfta.connected ? <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-[10px] text-emerald-200"><CheckCircle2 className="h-3 w-3" />Connected</span> : <span className="text-[10px] text-slate-500">Not connected</span>}
            </div>
            {connections?.lyfta.connected && <p className="mt-4 text-xs text-slate-400">Lyfta account ID: <span className="text-slate-200">{connections.lyfta.accountId || "Validated"}</span>. The saved key is encrypted and never returned to this page.</p>}
            <label className="mt-4 block text-xs text-slate-400">Lyfta personal API key<input type="password" autoComplete="new-password" value={lyftaApiKey} onChange={(e) => setLyftaApiKey(e.target.value)} className={field + " mt-1"} placeholder={connections?.lyfta.connected ? "Enter a replacement key to update" : "Paste your Lyfta API key"} /></label>
            <p className="mt-2 text-[10px] leading-4 text-slate-500">Generate a personal API key in Lyfta API settings. Lyfta shows it once; generating a new one replaces the previous active key. Forge sends it only to its server for validation and encrypted storage.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button className={primary} onClick={() => void saveLyftaKey()} disabled={!lyftaApiKey.trim() || connectionBusy !== ""}>{connectionBusy === "lyfta-save" ? "Validating…" : connections?.lyfta.connected ? "Update Lyfta key" : "Connect Lyfta"}</button>
              {connections?.lyfta.connected && <><button className={secondary} onClick={() => void syncLyfta()} disabled={connectionBusy !== ""}><RefreshCw className={"h-4 w-4 " + (connectionBusy === "lyfta-sync" ? "animate-spin" : "")} />{connectionBusy === "lyfta-sync" ? "Syncing history…" : (lyftaPage > 1 ? "Sync more history · page " + lyftaPage : "Sync all Lyfta workouts")}</button><button className={secondary} onClick={() => void disconnectLyfta()} disabled={connectionBusy !== ""}><Unplug className="h-4 w-4" />Disconnect</button></>}
            </div>
            <a className="mt-3 inline-block text-xs text-cyan-200 hover:underline" href="https://my.lyfta.app/community/api" target="_blank" rel="noreferrer">Lyfta API settings and documentation ↗</a>
          </article>

          <article className={panel + " xl:col-span-2"}>
            <div className="flex items-center gap-3"><div className="rounded-xl bg-cyan-400/10 p-3 text-cyan-200"><Mail className="h-5 w-5" /></div><div><h2 className="font-semibold text-white">Email reports</h2><p className="text-xs text-slate-500">Send a Forge activity report to your signed-in email</p></div></div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div><p className="text-sm text-slate-200">{connections?.email.destination || "Your NEXUS account email"}</p><p className="mt-1 text-xs text-slate-500">{connectionsLoading ? "Checking email setup…" : connections?.email.configured ? "Email provider configured on NEXUS." : "Email provider not configured. Add RESEND_API_KEY or SMTP_USER + SMTP_APP_PASSWORD in Vercel."}</p></div>
              <button className={primary} onClick={() => void emailReport()} disabled={busy !== "" || !connections?.email.configured}><Mail className="h-4 w-4" />{busy === "email" ? "Sending report…" : "Send 7-day report now"}</button>
            </div>
            <p className="mt-3 text-[10px] text-slate-500">The email includes activity and rest entries logged in Forge, including synced Strava and Lyfta sessions. This is a manual send; no recurring email schedule is enabled.</p>
          </article>

          <article className={panel + " xl:col-span-2"}>
            <h2 className="font-semibold text-white">Samsung Watch</h2>
            <p className="mt-2 text-sm leading-6 text-slate-400">Sleep and energy information can be entered manually. Samsung Health / Watch Bluetooth pairing is not implemented in this integration pass.</p>
          </article>
        </section>
        {syncSummary && <p role="status" className="rounded-xl border border-cyan-400/20 bg-cyan-400/5 px-4 py-3 text-xs text-cyan-100">{syncSummary}</p>}
      </>}
      <section className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
        <div><p className="text-xs font-medium text-slate-300">Your data is tied to your signed-in NEXUS account.</p><p className="mt-1 text-[10px] text-slate-600">The latest 1,000 Forge entries are shown here. External sync can be repeated page-by-page without duplicating previously imported sessions.</p></div>
        <div className="flex flex-wrap gap-2"><button className={secondary} onClick={exportData}><Download className="h-4 w-4" />Export JSON</button><label className={secondary + " cursor-pointer"}><FileUp className="h-4 w-4" />Import JSON<input type="file" accept=".json,application/json" onChange={(event) => void importData(event)} className="hidden" disabled={busy !== ""} /></label><button className={secondary} onClick={() => void emailReport()} disabled={busy !== ""}><Mail className="h-4 w-4" />{busy === "email" ? "Sending…" : "Email 7-day report"}</button></div>
      </section>
    </div>
  );
}
