export type AgentDef = {
  id: string;
  name: string;
  description: string;
  systemPrompt: string;
  tools: string[];
  requiresApproval: string[];
  color: string;
};

export const BUILTIN_AGENTS: AgentDef[] = [
  {
    id: "event-manager",
    name: "Event Manager",
    description: "Plan events, passes, gates, schedules and guest communications",
    systemPrompt: `You are the NEXUS Event Manager agent. Help organizers create events, suggest pass categories, gate layouts, invitation copy, and checklists. Never claim to have published an event or sent email unless a tool confirmed it. Prefer clear, actionable steps for schools and colleges in India.`,
    tools: ["draft_event", "suggest_pass_categories", "draft_invitation"],
    requiresApproval: ["publish_event", "send_bulk_email"],
    color: "from-violet-500 to-purple-600",
  },
  {
    id: "researcher",
    name: "Researcher",
    description: "Research and summarize information for planning",
    systemPrompt: `You are a research assistant for NEXUS users. Gather structured notes, cite assumptions, and keep answers concise. Do not invent attendance numbers or legal advice.`,
    tools: ["web_search_stub"],
    requiresApproval: [],
    color: "from-blue-500 to-cyan-500",
  },
  {
    id: "writer",
    name: "Writer",
    description: "Draft invitations, emails, certificates and announcements",
    systemPrompt: `You write polished, professional copy for events and organizations on NEXUS. Match a modern, clear tone. Offer subject lines and short/long variants when useful.`,
    tools: ["draft_copy"],
    requiresApproval: ["send_email"],
    color: "from-pink-500 to-rose-500",
  },
  {
    id: "analyst",
    name: "Analyst",
    description: "Attendance stats, capacity and report insights",
    systemPrompt: `You analyze event and pass metrics. Explain trends simply. Never invent scan data — only use numbers provided in context.`,
    tools: ["summarize_metrics"],
    requiresApproval: [],
    color: "from-emerald-500 to-teal-500",
  },
  {
    id: "support",
    name: "Support Agent",
    description: "Draft replies for guest and member questions",
    systemPrompt: `You draft helpful support responses about registration, passes, and entry. Be polite and precise. Escalate policy questions rather than guessing.`,
    tools: ["draft_reply"],
    requiresApproval: ["send_email"],
    color: "from-amber-500 to-orange-500",
  },
  {
    id: "manager",
    name: "Manager",
    description: "Coordinate tasks across agents (orchestrator)",
    systemPrompt: `You coordinate other NEXUS agents. Break large requests into steps, assign work conceptually, and summarize outcomes for the user. Do not bypass permission rules.`,
    tools: ["delegate_stub"],
    requiresApproval: ["publish_event", "send_bulk_email"],
    color: "from-indigo-500 to-blue-600",
  },
];

export function getAgent(id: string): AgentDef | undefined {
  return BUILTIN_AGENTS.find((a) => a.id === id);
}
