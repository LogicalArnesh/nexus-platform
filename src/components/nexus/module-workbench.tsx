"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft, ArrowUpRight, Bot, CheckCircle2, Circle, Download,
  FileText, GitBranch, Plus, RefreshCw, Save, Sparkles, Trash2,
} from "lucide-react";
import { getNexusModule } from "@/lib/nexus/modules";

type Project = {
  id: string;
  module: string;
  name: string;
  summary: string;
  status: string;
  payload: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

type FlowStep = { id: number; label: string; kind: string };
const fieldClass = "w-full rounded-xl border border-slate-700/80 bg-slate-950/70 px-3 py-2.5 text-sm text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/10";
const buttonClass = "inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-300/25 bg-emerald-300/10 px-3.5 py-2.5 text-sm font-semibold text-emerald-100 transition hover:bg-emerald-300/15 disabled:cursor-not-allowed disabled:opacity-50";

export function ModuleWorkbench({ moduleId }: { moduleId: string }) {
  const module = getNexusModule(moduleId)!;
  const [records, setRecords] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [name, setName] = useState("");
  const [summary, setSummary] = useState("");
  const [content, setContent] = useState("");
  const [output, setOutput] = useState("");
  const [search, setSearch] = useState("");
  const [steps, setSteps] = useState<FlowStep[]>([
    { id: 1, label: "Receive trigger", kind: "trigger" },
    { id: 2, label: "Validate input", kind: "condition" },
    { id: 3, label: "Prepare result", kind: "action" },
  ]);
  const [jsonTemplate, setJsonTemplate] = useState('{\n  "name": "sample",\n  "status": "active",\n  "score": 10\n}');
  const [sampleCount, setSampleCount] = useState(5);
  const [generatedJson, setGeneratedJson] = useState("");
  const [timelineDate, setTimelineDate] = useState(new Date().toISOString().slice(0, 16));
  const [shieldChecks, setShieldChecks] = useState<Record<string, boolean>>({});

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/nexus/projects?module=${encodeURIComponent(moduleId)}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load workspace records.");
      setRecords(data.projects || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load workspace records.");
    } finally {
      setLoading(false);
    }
  }, [moduleId]);

  useEffect(() => { void refresh(); }, [refresh]);

  const filteredRecords = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return records;
    return records.filter((record) => `${record.name} ${record.summary} ${JSON.stringify(record.payload)}`.toLowerCase().includes(needle));
  }, [records, search]);

  if (!module) return null;

  async function saveRecord(payload: Record<string, unknown> = {}) {
    if (!name.trim()) { setError("Give this workspace item a name first."); return; }
    setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/nexus/projects", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ module: moduleId, name: name.trim(), summary: summary.trim(), payload }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save the item.");
      setNotice("Saved to your private NEXUS workspace.");
      setName(""); setSummary("");
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed.");
    } finally { setSaving(false); }
  }

  async function runAi() {
    if (!content.trim()) { setError("Add a brief, notes or code sample first."); return; }
    if (!module.aiPrompt) return;
    setWorking(true); setError(""); setNotice(""); setOutput("");
    try {
      const response = await fetch("/api/ai/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: "auto", agentId: module.aiAgent || "researcher", useCase: module.name,
          messages: [{ role: "user", content: `${module.aiPrompt}\n\nWorkspace item: ${name || module.name}\n\nBrief / source material:\n${content.slice(0, 16000)}` }],
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "AI task failed.");
      if (!data.configured) throw new Error(data.content || "No AI provider is configured.");
      setOutput(data.content || "No output returned.");
      setNotice(`Generated by ${data.provider} · ${data.model}. The run is visible in AI Control Room.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "AI task failed.");
    } finally { setWorking(false); }
  }

  async function markDone(record: Project) {
    const response = await fetch("/api/nexus/projects", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: record.id, status: record.status === "done" ? "active" : "done" }),
    });
    if (response.ok) await refresh();
  }

  async function deleteRecord(record: Project) {
    const response = await fetch(`/api/nexus/projects?id=${encodeURIComponent(record.id)}`, { method: "DELETE" });
    if (response.ok) await refresh();
  }

  function makeSamples() {
    try {
      const template = JSON.parse(jsonTemplate);
      if (!template || typeof template !== "object" || Array.isArray(template)) throw new Error("Use a JSON object template.");
      const rows = Array.from({ length: Math.max(1, Math.min(100, sampleCount)) }, (_, index) => {
        const sample: Record<string, unknown> = { ...template };
        for (const [key, value] of Object.entries(sample)) {
          if (typeof value === "string") sample[key] = `${value}_${index + 1}`;
          else if (typeof value === "number") sample[key] = value + index;
          else if (typeof value === "boolean") sample[key] = index % 2 === 0 ? value : !value;
        }
        sample.__sample = index + 1;
        return sample;
      });
      setGeneratedJson(JSON.stringify(rows, null, 2)); setError("");
    } catch {
      setError("The template must be valid JSON (an object)."); setGeneratedJson("");
    }
  }

  function downloadJson() {
    if (!generatedJson) return;
    const blob = new Blob([generatedJson], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = "nexus-synthlab-fixtures.json"; anchor.click();
    URL.revokeObjectURL(url);
  }

  function dryRun() {
    const lines = steps.map((step, index) => `${String(index + 1).padStart(2, "0")}  ${step.kind.toUpperCase()}  ${step.label}  ·  simulated success`);
    setOutput(["FLOWSTATE DRY-RUN", "No external actions were executed.", "", ...lines].join("\n"));
  }

  const shieldItems = ["Access is protected by authentication", "Administrative routes enforce server-side roles", "Secrets are not exposed in browser responses", "Production environment variables are restricted", "Backups and recovery have been reviewed", "Dependencies and updates are reviewed"];

  return (
    <div className="mx-auto max-w-6xl space-y-6 animate-enter">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <Link href="/dashboard/apps" className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-emerald-200"><ArrowLeft className="h-3.5 w-3.5" /> All mini-apps</Link>
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-emerald-300">{module.eyebrow} · NEXUS workbench</p>
          <h1 className="text-3xl font-bold tracking-tight text-white">{module.name}</h1>
          <p className="max-w-3xl text-sm leading-6 text-slate-400">{module.longDescription}</p>
        </div>
        {moduleId === "pulse" && <Link href="/dashboard/control-room" className={buttonClass}>Open live analytics <ArrowUpRight className="h-4 w-4" /></Link>}
      </div>

      {moduleId === "pulse" ? (
        <div className="rounded-2xl border border-cyan-400/20 bg-slate-900/70 p-6">
          <div className="flex items-start gap-3"><div className="rounded-xl bg-cyan-400/10 p-3 text-cyan-200"><Bot className="h-5 w-5" /></div><div><h2 className="font-semibold text-white">NEXUS AI request analytics</h2><p className="mt-1 text-sm text-slate-400">Provider health, model traces, tokens, latency, errors and cost values when the provider actually returns them.</p></div></div>
          <Link href="/dashboard/control-room" className={`${buttonClass} mt-5`}>Open Control Room <ArrowUpRight className="h-4 w-4" /></Link>
        </div>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(300px,.82fr)]">
          <section className="rounded-2xl border border-slate-700/70 bg-slate-900/65 p-5 sm:p-6">
            <div className="mb-5 flex items-center gap-2"><Sparkles className="h-4 w-4 text-emerald-300" /><h2 className="font-semibold text-white">Create workspace item</h2></div>
            <div className="space-y-4">
              <div><label className="mb-1.5 block text-xs text-slate-400">Name</label><input className={fieldClass} value={name} onChange={(e) => setName(e.target.value)} placeholder={`${module.name} workspace item`} maxLength={100} /></div>
              <div><label className="mb-1.5 block text-xs text-slate-400">Summary / objective</label><input className={fieldClass} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="What is this item for?" maxLength={600} /></div>

              {moduleId === "flowstate" && (
                <div className="space-y-3 rounded-xl border border-slate-700/70 bg-slate-950/50 p-4">
                  <div className="flex items-center justify-between"><h3 className="text-sm font-semibold text-white">Workflow steps</h3><button className="text-xs text-emerald-200 hover:text-white" onClick={() => setSteps((current) => [...current, { id: Date.now(), label: `New step ${current.length + 1}`, kind: "action" }])}><Plus className="mr-1 inline h-3.5 w-3.5" />Add step</button></div>
                  {steps.map((step, index) => <div key={step.id} className="grid grid-cols-[32px_1fr_110px_30px] items-center gap-2"><span className="text-xs text-slate-500">{String(index + 1).padStart(2, "0")}</span><input className={fieldClass} value={step.label} onChange={(e) => setSteps((all) => all.map((item) => item.id === step.id ? { ...item, label: e.target.value } : item))} /><select className={fieldClass} value={step.kind} onChange={(e) => setSteps((all) => all.map((item) => item.id === step.id ? { ...item, kind: e.target.value } : item))}><option value="trigger">Trigger</option><option value="condition">Condition</option><option value="action">Action</option></select><button aria-label="Remove step" className="text-slate-500 hover:text-red-300" onClick={() => setSteps((all) => all.filter((item) => item.id !== step.id))}><Trash2 className="h-4 w-4" /></button></div>)}
                  <button className={buttonClass} onClick={dryRun}><GitBranch className="h-4 w-4" /> Dry-run workflow</button>
                </div>
              )}

              {moduleId === "synthlab" && (
                <div className="space-y-3"><label className="block text-xs text-slate-400">JSON object template</label><textarea className={`${fieldClass} min-h-40 font-mono text-xs`} value={jsonTemplate} onChange={(e) => setJsonTemplate(e.target.value)} /><div className="flex flex-wrap items-center gap-3"><label className="text-xs text-slate-400">Records <input type="number" min={1} max={100} value={sampleCount} onChange={(e) => setSampleCount(Number(e.target.value))} className="ml-2 w-20 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white" /></label><button className={buttonClass} onClick={makeSamples}>Generate fixtures</button>{generatedJson && <button className="text-xs text-cyan-200" onClick={downloadJson}><Download className="mr-1 inline h-3.5 w-3.5" />Export JSON</button>}</div>{generatedJson && <pre className="max-h-64 overflow-auto rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs text-emerald-100">{generatedJson}</pre>}</div>
              )}

              {moduleId === "shield" && (
                <div className="space-y-2 rounded-xl border border-slate-700/70 bg-slate-950/50 p-4"><h3 className="mb-2 text-sm font-semibold text-white">Defensive review checklist</h3>{shieldItems.map((item) => <label key={item} className="flex cursor-pointer items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={!!shieldChecks[item]} onChange={(e) => setShieldChecks((current) => ({ ...current, [item]: e.target.checked }))} className="accent-emerald-400" />{item}</label>)}<p className="pt-1 text-[11px] text-slate-500">Self-review only. This does not run a penetration test or certify compliance.</p></div>
              )}

              {moduleId === "chronos" && <div className="grid gap-2 sm:grid-cols-[220px_1fr]"><label className="text-xs text-slate-400">Milestone date<input type="datetime-local" className={`${fieldClass} mt-1`} value={timelineDate} onChange={(e) => setTimelineDate(e.target.value)} /></label><label className="text-xs text-slate-400">Event / milestone<input className={`${fieldClass} mt-1`} value={content} onChange={(e) => setContent(e.target.value)} placeholder="Describe the milestone" /></label></div>}

              {moduleId !== "flowstate" && moduleId !== "synthlab" && moduleId !== "shield" && moduleId !== "chronos" && (
                <div><label className="mb-1.5 block text-xs text-slate-400">{moduleId === "vault" ? "Document text / Markdown" : moduleId === "codetrace" ? "Code, stack trace and reproduction steps" : moduleId === "sentinel" ? "Service URL, SLO, owner and incident notes" : moduleId === "teamspace" ? "Task details and acceptance criteria" : moduleId === "localiq" ? "Competitor, location, observation and evidence" : "Brief, notes or source material"}</label><textarea className={`${fieldClass} min-h-40`} value={content} onChange={(e) => setContent(e.target.value)} placeholder={moduleId === "vault" ? "Paste your notes or Markdown here. Text only, up to 30 KB per item." : moduleId === "codetrace" ? "Paste the relevant code and exact error message…" : moduleId === "sentinel" ? "https://status.example.com · owner · expected availability · incident response notes" : "Add the details you want to keep in this workspace…"} /></div>
              )}

              {module.mode === "ai" && <button className={buttonClass} disabled={working || !content.trim()} onClick={runAi}>{working ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Bot className="h-4 w-4" />}{working ? "Working with your configured AI…" : "Run AI workbench"}</button>}
              {output && <div className="rounded-xl border border-cyan-400/20 bg-cyan-400/5 p-4"><div className="mb-2 flex items-center gap-2 text-xs font-semibold text-cyan-200"><Sparkles className="h-3.5 w-3.5" />Result</div><pre className="max-h-[420px] overflow-auto whitespace-pre-wrap break-words text-xs leading-6 text-slate-200">{output}</pre><button className="mt-3 text-xs text-emerald-200 hover:underline" onClick={() => void saveRecord({ content, aiOutput: output })}><Save className="mr-1 inline h-3.5 w-3.5" />Save AI result</button></div>}

              <div className="flex flex-wrap gap-2 border-t border-slate-800 pt-4"><button className={buttonClass} disabled={saving} onClick={() => void saveRecord({ content, steps: moduleId === "flowstate" ? steps : undefined, shieldChecks: moduleId === "shield" ? shieldChecks : undefined, timelineDate: moduleId === "chronos" ? timelineDate : undefined, generatedJson: moduleId === "synthlab" ? generatedJson : undefined, dryRunOutput: moduleId === "flowstate" ? output : undefined })}><Save className="h-4 w-4" />{saving ? "Saving…" : "Save workspace item"}</button><button className="rounded-xl border border-slate-700 px-3.5 py-2.5 text-sm text-slate-400 hover:text-white" onClick={() => { setContent(""); setOutput(""); setError(""); setNotice(""); }}>Clear editor</button></div>
              {notice && <p className="text-xs text-emerald-300">{notice}</p>}
              {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-700/70 bg-slate-900/65 p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-2"><div><h2 className="font-semibold text-white">Saved workspace</h2><p className="mt-1 text-xs text-slate-500">Private records attached to your account</p></div><button aria-label="Refresh records" className="rounded-lg border border-slate-700 p-2 text-slate-400 hover:text-emerald-200" onClick={() => void refresh()}><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /></button></div>
            <input className={fieldClass} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search saved items…" />
            <div className="mt-4 space-y-2">
              {loading && <p className="text-sm text-slate-500">Loading records…</p>}
              {!loading && filteredRecords.length === 0 && <div className="rounded-xl border border-dashed border-slate-700 p-6 text-center"><FileText className="mx-auto h-6 w-6 text-slate-600" /><p className="mt-2 text-sm text-slate-400">No saved records yet.</p><p className="mt-1 text-xs text-slate-600">Create a record to start building this workspace.</p></div>}
              {filteredRecords.map((record) => <article key={record.id} className="rounded-xl border border-slate-700/70 bg-slate-950/40 p-3"><div className="flex items-start gap-2"><button aria-label="Toggle done" onClick={() => void markDone(record)} className={`mt-0.5 ${record.status === "done" ? "text-emerald-300" : "text-slate-600 hover:text-emerald-200"}`}>{record.status === "done" ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-4 w-4" />}</button><div className="min-w-0 flex-1"><h3 className={`text-sm font-medium ${record.status === "done" ? "text-slate-500 line-through" : "text-slate-100"}`}>{record.name}</h3>{record.summary && <p className="mt-1 text-xs leading-5 text-slate-500">{record.summary}</p>}<p className="mt-2 text-[10px] text-slate-600">{new Date(record.created_at).toLocaleString()} · {record.status}</p></div><button aria-label="Delete saved record" onClick={() => void deleteRecord(record)} className="text-slate-600 hover:text-rose-300"><Trash2 className="h-3.5 w-3.5" /></button></div>{typeof record.payload?.aiOutput === "string" && <details className="mt-2"><summary className="cursor-pointer text-xs text-cyan-200">View AI result</summary><pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap text-[11px] leading-5 text-slate-400">{record.payload.aiOutput}</pre></details>}{Array.isArray(record.payload?.steps) && <p className="mt-2 text-[10px] text-slate-500">{(record.payload.steps as FlowStep[]).length} workflow steps</p>}</article>)}
            </div>
          </section>
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-t border-slate-800 pt-4">
        <Link href="/dashboard/apps" className="text-xs text-slate-500 hover:text-emerald-200">← Module directory</Link>
        <span className="text-slate-700">·</span>
        <Link href="/dashboard/control-room" className="text-xs text-slate-500 hover:text-emerald-200">AI Control Room</Link>
        <span className="text-slate-700">·</span>
        <Link href="/settings/api-keys" className="text-xs text-slate-500 hover:text-emerald-200">Provider keys</Link>
      </div>
    </div>
  );
}
