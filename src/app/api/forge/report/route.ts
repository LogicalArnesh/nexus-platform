import { NextRequest, NextResponse } from "next/server";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { getDb } from "@/lib/db";
import { ensureForgeIntegrationSchema } from "@/lib/forge/integrations";
import { sendEmail } from "@/lib/email";

function escapeHtml(value: string) {
  const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return value.replace(/[&<>"']/g, (character) => entities[character] || character);
}

export async function POST(request: NextRequest) {
  try {
    const user = await getUserFromSessionToken(request.cookies.get("nexus_session")?.value);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await ensureForgeIntegrationSchema();
    const db = getDb();
    const result = await db.execute({
      sql: "SELECT name, payload_json FROM nexus_app_projects WHERE user_id = ? AND module = 'forge' ORDER BY created_at DESC LIMIT 1000",
      args: [user.id],
    });
    const start = new Date();
    start.setDate(start.getDate() - 6);
    const startKey = start.toISOString().slice(0, 10);
    const todayKey = new Date().toISOString().slice(0, 10);
    const entries = result.rows.flatMap((row) => {
      try {
        const payload = JSON.parse(String(row.payload_json || "{}"));
        if (!payload || typeof payload !== "object" || typeof payload.date !== "string") return [];
        if (payload.date < startKey || payload.date > todayKey) return [];
        return [{
          name: String(row.name || "Activity"),
          date: String(payload.date),
          type: payload.type === "rest" ? "Rest / recovery" : "Activity",
          category: String(payload.category || "other"),
          duration: Number(payload.durationMinutes) || 0,
          sleep: typeof payload.sleepQuality === "number" ? payload.sleepQuality : null,
          energy: typeof payload.energy === "number" ? payload.energy : null,
          source: String(payload.provider || payload.source || "manual"),
          notes: String(payload.notes || ""),
          exercises: Array.isArray(payload.providerDetails?.exercises)
            ? payload.providerDetails.exercises.map((exercise: any) => {
                const sets = Array.isArray(exercise?.sets) ? exercise.sets : [];
                const unit = String(payload.providerDetails?.weightUnit || "");
                const detail = sets.map((set: any) => [
                  set?.weight ? String(set.weight) + (unit ? " " + unit : "") : "",
                  set?.reps ? String(set.reps) + " reps" : "",
                  set?.duration ? String(set.duration) : "",
                  set?.distance ? String(set.distance) : "",
                ].filter(Boolean).join(" × ")).filter(Boolean).join(", ");
                return String(exercise?.name || "Exercise") + ": " + (detail || sets.length + " sets");
              }).join("; ")
            : "",
        }];
      } catch { return []; }
    });
    const activityCount = entries.filter((entry) => entry.type === "Activity").length;
    const restCount = entries.filter((entry) => entry.type === "Rest / recovery").length;
    const minutes = entries.reduce((sum, entry) => sum + entry.duration, 0);
    const average = (key: "sleep" | "energy") => {
      const values = entries.map((entry) => entry[key]).filter((value): value is number => typeof value === "number");
      return values.length ? (values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1) : "—";
    };
    const rows = entries.map((entry) =>
      "<tr><td style=\"padding:9px;border-bottom:1px solid #243244;color:#cbd5e1\">" + escapeHtml(entry.date) +
      "</td><td style=\"padding:9px;border-bottom:1px solid #243244;color:#cbd5e1\">" + escapeHtml(entry.name) +
      "</td><td style=\"padding:9px;border-bottom:1px solid #243244;color:#94a3b8\">" + escapeHtml(entry.category) +
      "</td><td style=\"padding:9px;border-bottom:1px solid #243244;color:#94a3b8\">" + escapeHtml(entry.source) +
      "</td><td style=\"padding:9px;border-bottom:1px solid #243244;color:#94a3b8\">" + escapeHtml(entry.exercises || entry.notes) +
      "</td><td style=\"padding:9px;border-bottom:1px solid #243244;color:#cbd5e1;text-align:right\">" + entry.duration + " min</td></tr>"
    ).join("");
    const fullName = user.fullName ? escapeHtml(user.fullName) : "there";
    const html = "<!doctype html><html><body style=\"margin:0;padding:28px;background:#07120f;color:#e2e8f0;font-family:Arial,sans-serif\">" +
      "<div style=\"max-width:680px;margin:auto;padding:24px;border:1px solid #25413b;border-radius:16px;background:#0b1917\">" +
      "<p style=\"color:#34d399;letter-spacing:2px;font-size:12px;font-weight:bold\">NEXUS · FORGE</p>" +
      "<h1 style=\"font-size:24px;color:white\">Your 7-day activity summary</h1>" +
      "<p style=\"color:#94a3b8\">Hi " + fullName + ", here's a summary of the entries you logged from " + startKey + " to " + todayKey + ".</p>" +
      "<p style=\"color:#cbd5e1\">Activities: <strong>" + activityCount + "</strong> · Rest entries: <strong>" + restCount + "</strong> · Logged minutes: <strong>" + minutes + "</strong></p>" +
      "<p style=\"color:#cbd5e1;font-size:13px\">Average sleep rating: " + average("sleep") + "/10 · Average energy rating: " + average("energy") + "/10</p>" +
      "<table width=\"100%\" cellspacing=\"0\" style=\"border-collapse:collapse;margin-top:18px\"><thead><tr>" +
      "<th align=\"left\" style=\"padding:9px;color:#64748b\">Date</th><th align=\"left\" style=\"padding:9px;color:#64748b\">Entry</th>" +
      "<th align=\"left\" style=\"padding:9px;color:#64748b\">Category</th><th align=\"left\" style=\"padding:9px;color:#64748b\">Source</th>" +
      "<th align=\"left\" style=\"padding:9px;color:#64748b\">Exercise details / notes</th><th align=\"right\" style=\"padding:9px;color:#64748b\">Duration</th>" +
      "</tr></thead><tbody>" + (rows || "<tr><td colspan=\"6\" style=\"padding:12px;color:#94a3b8\">No entries for this period.</td></tr>") +
      "</tbody></table><p style=\"margin-top:20px;color:#64748b;font-size:11px\">Ratings are your own journal check-ins. This report is not a medical assessment or training prescription.</p></div></body></html>";
    const delivery = await sendEmail({
      to: user.email,
      subject: "Your NEXUS Forge · 7-day activity report",
      html,
      text: "Forge 7-day report: " + activityCount + " activities, " + restCount + " rest entries, " + minutes +
        " logged minutes. Average sleep rating " + average("sleep") + "/10; average energy rating " + average("energy") + "/10.",
    });
    if (!delivery.ok) return NextResponse.json({ error: delivery.error || "Email delivery failed.", provider: delivery.provider }, { status: 503 });
    return NextResponse.json({ ok: true, provider: delivery.provider }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[api/forge/report]", error);
    return NextResponse.json({ error: "Could not generate the Forge report." }, { status: 500 });
  }
}
