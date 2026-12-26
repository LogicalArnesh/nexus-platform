export type NexusModuleId =
  | "sentinel"
  | "pixelforge"
  | "orbit"
  | "flowstate"
  | "vault"
  | "pulse"
  | "forge"
  | "codetrace"
  | "synthlab"
  | "teamspace"
  | "shield"
  | "chronos"
  | "localiq";

export type NexusModule = {
  id: NexusModuleId;
  name: string;
  eyebrow: string;
  description: string;
  longDescription: string;
  icon: string;
  accent: "mint" | "cyan" | "teal" | "blue";
  category: string;
  highlights: string[];
  mode: "workspace" | "ai" | "builder" | "analytics";
  aiAgent?: string;
  aiPrompt?: string;
};

export const NEXUS_MODULES: NexusModule[] = [
  {
    id: "sentinel", name: "SENTINEL", eyebrow: "Observability", description: "Monitor catalogues, service targets and incident notes.",
    longDescription: "A workspace for service inventory, reliability objectives, incident records and review notes. Scheduled probes and alert delivery require a separately configured worker; saved monitor definitions are not presented as live uptime checks.",
    icon: "activity", accent: "mint", category: "Operations", mode: "workspace",
    highlights: ["Service registry", "SLO and ownership notes", "Incident timeline", "Response playbooks"],
  },
  {
    id: "pixelforge", name: "PIXELFORGE", eyebrow: "Design engineering", description: "Turn product briefs into interface specs and starter code.",
    longDescription: "An AI-assisted design-to-code workbench for requirements, component plans, responsive behaviour and code drafts. Generated output is a draft until reviewed and run in your own project.",
    icon: "panels-top-left", accent: "cyan", category: "Creation", mode: "ai", aiAgent: "writer",
    aiPrompt: "Act as a senior product designer and frontend engineer. Convert the product brief into a detailed design system, page hierarchy, responsive behaviour, component inventory and implementation draft. Be explicit about assumptions and do not claim the code was executed.",
    highlights: ["Design briefs", "Component inventory", "Responsive specs", "Code draft generation"],
  },
  {
    id: "orbit", name: "ORBIT", eyebrow: "Knowledge intelligence", description: "Build a structured research library with AI synthesis.",
    longDescription: "Collect source links and your own notes, then ask the configured model to synthesize the material you provide. The assistant must distinguish provided evidence from assumptions; external web retrieval is not implied.",
    icon: "orbit", accent: "blue", category: "Knowledge", mode: "ai", aiAgent: "researcher",
    aiPrompt: "Act as a careful research analyst. Synthesize only the source material and notes supplied in this workspace. Separate supported facts, open questions and assumptions. Never invent citations or imply that you browsed sources you were not given.",
    highlights: ["Source library", "Research notes", "Evidence summaries", "Open questions"],
  },
  {
    id: "flowstate", name: "FLOWSTATE", eyebrow: "Workflow design", description: "Compose visual workflows and run safe local dry-runs.",
    longDescription: "A node-based workflow planner with ordered steps, inputs, conditions and a local dry-run preview. Actual external automation, schedules and webhooks require separately configured connectors and a worker.",
    icon: "workflow", accent: "teal", category: "Automation", mode: "builder",
    highlights: ["Step builder", "Conditions and branches", "Dry-run output", "Execution notes"],
  },
  {
    id: "vault", name: "VAULT", eyebrow: "Document intelligence", description: "Store and search text notes and lightweight documents.",
    longDescription: "A personal document notebook for pasted text and supported text files. It stores text content in the application database; binary object storage, OCR and full document permission-sharing are separate integrations.",
    icon: "vault", accent: "blue", category: "Knowledge", mode: "workspace",
    highlights: ["Text and Markdown notes", "Full-text search", "Tags and summaries", "Saved document records"],
  },
  {
    id: "pulse", name: "PULSE", eyebrow: "Analytics", description: "Explore actual NEXUS AI requests, tokens and provider traces.",
    longDescription: "Provider and model usage analytics based on successful and failed requests recorded by NEXUS. Provider-billed costs and remaining quotas appear only when the provider exposes those values to the configured credential.",
    icon: "chart-no-axes-combined", accent: "mint", category: "Intelligence", mode: "analytics",
    highlights: ["Request trends", "Token consumption", "Provider and model mix", "Latency and failures"],
  },
  {
    id: "forge", name: "FORGE", eyebrow: "Fitness intelligence", description: "Keep an organized record of activity, rest, sleep check-ins and progress.",
    longDescription: "A private activity journal inside your NEXUS account. Log workouts and rest days, record manual Samsung Watch sleep check-ins, review calendar and progress trends, export your records, and request an AI reflection. It does not provide medical assessments or prescribed training plans.",
    icon: "dumbbell", accent: "mint", category: "Wellbeing", mode: "workspace",
    highlights: ["Manual activity log", "Sleep and energy check-ins", "Progress charts", "Activity calendar"],
  },
  {
    id: "codetrace", name: "CODETRACE", eyebrow: "Developer tools", description: "Inspect code, understand errors and produce debugging plans.",
    longDescription: "An AI-assisted debugging workspace for pasted code, stack traces and reproduction notes. It explains likely causes and suggests changes; it does not execute untrusted code or modify a connected repository automatically.",
    icon: "code-xml", accent: "cyan", category: "Developer", mode: "ai", aiAgent: "analyst",
    aiPrompt: "Act as a senior software debugging engineer. Analyze the supplied code and error. Identify the likely root cause, cite the exact supplied symbols or lines when possible, explain uncertainty, and propose a minimal patch plus verification tests. Do not claim to run code.",
    highlights: ["Code and error workspace", "Root-cause analysis", "Patch suggestions", "Verification checklist"],
  },
  {
    id: "synthlab", name: "SYNTHLAB", eyebrow: "Data engineering", description: "Generate repeatable JSON fixtures from a template.",
    longDescription: "A deterministic client-side fixture generator for JSON templates. Generated records are previews until saved or exported; it does not connect to production databases or generate real personal information.",
    icon: "database", accent: "teal", category: "Developer", mode: "builder",
    highlights: ["JSON template", "Repeatable sample records", "Schema validation", "JSON export"],
  },
  {
    id: "teamspace", name: "TEAMSPACE", eyebrow: "Work management", description: "Track tasks, owners, status and project notes.",
    longDescription: "A lightweight personal task and project board. Records are private to the signed-in account in this first slice; organization-wide live collaboration and presence require the platform's full organization membership and realtime layer.",
    icon: "users", accent: "blue", category: "Work", mode: "workspace",
    highlights: ["Project records", "Task status", "Notes", "Personal activity"],
  },
  {
    id: "shield", name: "SHIELD", eyebrow: "Security posture", description: "Run a guided defensive configuration review.",
    longDescription: "A defensive security checklist and evidence notebook for your own applications. It does not scan third-party targets, exploit systems or certify compliance; findings are self-reported until verified by an authorized audit.",
    icon: "shield-check", accent: "mint", category: "Operations", mode: "workspace",
    highlights: ["Security checklist", "Evidence notes", "Risk register", "Remediation tracker"],
  },
  {
    id: "chronos", name: "CHRONOS", eyebrow: "Timeline intelligence", description: "Create searchable event timelines and milestone views.",
    longDescription: "A date-based timeline builder for project milestones, incidents and research events, with saved entries and chronological views.",
    icon: "calendar-clock", accent: "cyan", category: "Work", mode: "builder",
    highlights: ["Milestones", "Chronological feed", "Categories", "Saved timelines"],
  },
  {
    id: "localiq", name: "LOCALIQ", eyebrow: "Market intelligence", description: "Organize local market observations and competitor notes.",
    longDescription: "A workspace for manually collected market observations, competitor profiles and comparison notes. It does not scrape business listings or claim to provide live local market data.",
    icon: "map-pinned", accent: "teal", category: "Intelligence", mode: "workspace",
    highlights: ["Market observations", "Competitor notes", "Comparison records", "AI synthesis"],
  },
];

export function getNexusModule(id: string): NexusModule | undefined {
  return NEXUS_MODULES.find((item) => item.id === id);
}
