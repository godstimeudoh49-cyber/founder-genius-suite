import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { CHAT_MODEL, completeJson, embedText, parseJsonObject } from "./ai-gateway.server";

type Client = SupabaseClient<Database>;
type Enums = Database["public"]["Enums"];

/** Rough blended cost per 1M tokens for the default gateway chat model, in USD. */
const COST_PER_MILLION = 0.4;

export type RetrievedMemory = {
  id: string;
  title: string | null;
  content: string;
  source: Enums["memory_source"];
};

/**
 * Retrieval layer: semantic search over company memory with a graceful
 * importance-ordered fallback when embeddings are unavailable.
 */
export async function retrieveMemories(
  supabase: Client,
  orgId: string,
  query: string,
  limit = 8,
): Promise<RetrievedMemory[]> {
  try {
    const embedding = await embedText(query || "company context");
    const { data } = await supabase.rpc("match_memories", {
      _org: orgId,
      query_embedding: embedding as unknown as string,
      match_count: limit,
    });
    if (data && data.length > 0) {
      return data.map((m) => ({
        id: m.id,
        title: m.title,
        content: m.content,
        source: m.source,
      }));
    }
  } catch (error) {
    console.error("founder-brain retrieval failed", error);
  }

  const { data } = await supabase
    .from("memories")
    .select("id, title, content, source")
    .eq("org_id", orgId)
    .order("importance", { ascending: false })
    .limit(limit);
  return data ?? [];
}

export function formatMemoryBlock(memories: RetrievedMemory[]) {
  if (memories.length === 0) return "No company memories captured yet.";
  return memories
    .map((m, i) => `[${i + 1}] (${m.source}${m.title ? ` — ${m.title}` : ""}) ${m.content}`)
    .join("\n");
}

/** Records a gateway call against the organization's AI usage ledger. */
export async function logAiUsage(
  supabase: Client,
  input: {
    orgId: string;
    userId: string | null;
    surface: string;
    agentKey?: Enums["agent_key"] | null;
    tokensIn: number;
    tokensOut: number;
  },
) {
  const total = input.tokensIn + input.tokensOut;
  const { error } = await supabase.from("ai_usage").insert({
    org_id: input.orgId,
    user_id: input.userId,
    surface: input.surface,
    agent_key: input.agentKey ?? null,
    model: CHAT_MODEL,
    tokens_in: input.tokensIn,
    tokens_out: input.tokensOut,
    tokens_total: total,
    estimated_cost: Number(((total / 1_000_000) * COST_PER_MILLION).toFixed(6)),
  });
  if (error) console.error("failed to record ai usage", error);
}

// ---------------------------------------------------------------------------
// Founder brief: deterministic signals + one AI insight over retrieved memory
// ---------------------------------------------------------------------------

const PRIORITY_WEIGHT: Record<Enums["task_priority"], number> = {
  urgent: 40,
  high: 28,
  medium: 14,
  low: 6,
};

function today() {
  return new Date().toISOString().slice(0, 10);
}

function daysBetween(iso: string) {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
}

/**
 * Deterministic AI priority score so the board is useful without a model call.
 * Blend of stated priority, deadline pressure and provenance.
 */
export function priorityScore(task: {
  priority: Enums["task_priority"];
  due_date: string | null;
  status: Enums["task_status"];
  ai_generated?: boolean | null;
  ai_priority_score?: number | null;
}) {
  if (typeof task.ai_priority_score === "number") return task.ai_priority_score;
  let score = 30 + PRIORITY_WEIGHT[task.priority];
  if (task.due_date) {
    const days = Math.floor((new Date(task.due_date).getTime() - Date.now()) / 86_400_000);
    if (days < 0) score += 26;
    else if (days <= 1) score += 20;
    else if (days <= 3) score += 12;
    else if (days <= 7) score += 6;
  }
  if (task.status === "in_progress" || task.status === "review") score += 6;
  if (task.ai_generated) score += 4;
  return Math.max(1, Math.min(100, score));
}

export function priorityReason(task: {
  priority: Enums["task_priority"];
  due_date: string | null;
  ai_generated?: boolean | null;
  ai_priority_reason?: string | null;
}) {
  if (task.ai_priority_reason) return task.ai_priority_reason;
  const parts: string[] = [];
  if (task.priority === "urgent" || task.priority === "high") parts.push("High business impact");
  if (task.due_date && task.due_date < today()) parts.push("Overdue");
  else if (task.due_date) parts.push("Deadline approaching");
  if (task.ai_generated) parts.push("Raised by an AI agent");
  return parts.join(" · ") || "Routine execution";
}

export async function loadFounderBrief(supabase: Client, orgId: string, userId: string) {
  const [tasks, deals, meetings, customers, leads, metrics, memories, decisions, docs, notifications] =
    await Promise.all([
      supabase
        .from("tasks")
        .select(
          "id, title, status, priority, due_date, source, ai_generated, ai_priority_score, ai_priority_reason",
        )
        .eq("org_id", orgId)
        .neq("status", "done")
        .neq("status", "cancelled")
        .limit(200),
      supabase
        .from("deals")
        .select("id, name, value, stage, probability, expected_close, updated_at")
        .eq("org_id", orgId)
        .limit(200),
      supabase
        .from("meetings")
        .select("id, title, starts_at, summary, action_items")
        .eq("org_id", orgId)
        .order("starts_at", { ascending: false })
        .limit(10),
      supabase.from("customers").select("id, name, mrr, status, health_score").eq("org_id", orgId),
      supabase.from("leads").select("id, full_name, score, status, created_at").eq("org_id", orgId).limit(200),
      supabase
        .from("analytics_daily")
        .select("day, mrr, revenue, active_users")
        .eq("org_id", orgId)
        .order("day", { ascending: false })
        .limit(60),
      supabase.from("memories").select("id", { count: "exact", head: true }).eq("org_id", orgId),
      supabase
        .from("decisions")
        .select("id, question, verdict, confidence, status, created_at")
        .eq("org_id", orgId)
        .order("created_at", { ascending: false })
        .limit(6),
      supabase
        .from("documents")
        .select("id, title, status, created_at")
        .eq("org_id", orgId)
        .order("created_at", { ascending: false })
        .limit(6),
      supabase
        .from("notifications")
        .select("id, title, body, kind, read_at, created_at")
        .eq("org_id", orgId)
        .order("created_at", { ascending: false })
        .limit(8),
    ]);

  const taskRows = tasks.data ?? [];
  const dealRows = deals.data ?? [];
  const day = today();

  const priorities = taskRows
    .map((t) => ({
      id: t.id,
      title: t.title,
      status: t.status,
      priority: t.priority,
      dueDate: t.due_date,
      source: t.source,
      aiGenerated: t.ai_generated,
      score: priorityScore(t),
      reason: priorityReason(t),
    }))
    .sort((a, b) => b.score - a.score);

  const openDeals = dealRows.filter((d) => d.stage !== "won" && d.stage !== "lost");
  const staleDeals = openDeals.filter((d) => daysBetween(d.updated_at) >= 7);
  const overdue = priorities.filter((t) => t.dueDate && t.dueDate < day);

  const upcomingMeetings = (meetings.data ?? [])
    .filter((m) => new Date(m.starts_at).getTime() >= Date.now())
    .slice(0, 4);

  const opportunities = [
    ...openDeals
      .filter((d) => d.probability >= 50)
      .sort((a, b) => Number(b.value) * b.probability - Number(a.value) * a.probability)
      .slice(0, 4)
      .map((d) => ({
        kind: "deal" as const,
        title: d.name,
        detail: `${d.stage} · ${d.probability}% · closes ${d.expected_close ?? "unscheduled"}`,
        value: Number(d.value),
      })),
    ...(customers.data ?? [])
      .filter((c) => c.status === "active" && c.health_score >= 80)
      .sort((a, b) => Number(b.mrr) - Number(a.mrr))
      .slice(0, 2)
      .map((c) => ({
        kind: "expansion" as const,
        title: `Expansion: ${c.name}`,
        detail: `Healthy at ${c.health_score}/100 · $${Number(c.mrr).toFixed(0)} MRR`,
        value: Number(c.mrr) * 12 * 0.2,
      })),
    ...(leads.data ?? [])
      .filter((l) => l.score >= 70 && l.status !== "won" && l.status !== "lost")
      .slice(0, 2)
      .map((l) => ({
        kind: "lead" as const,
        title: `Hot lead: ${l.full_name}`,
        detail: `Score ${l.score}/100 · ${l.status}`,
        value: 0,
      })),
  ];

  const series = (metrics.data ?? []).slice().reverse();
  const mrrNow = Number(series.at(-1)?.mrr ?? 0);
  const mrrPrev = Number(series.at(-8)?.mrr ?? mrrNow);
  const mrrTrend = mrrPrev > 0 ? ((mrrNow - mrrPrev) / mrrPrev) * 100 : 0;

  const risks = [
    ...(overdue.length > 0
      ? [
          {
            kind: "execution" as const,
            title: `${overdue.length} overdue task${overdue.length === 1 ? "" : "s"}`,
            detail: overdue
              .slice(0, 3)
              .map((t) => t.title)
              .join(" · "),
          },
        ]
      : []),
    ...(staleDeals.length > 0
      ? [
          {
            kind: "pipeline" as const,
            title: `${staleDeals.length} deal${staleDeals.length === 1 ? "" : "s"} with no movement in 7+ days`,
            detail: staleDeals
              .slice(0, 3)
              .map((d) => `${d.name} ($${Number(d.value).toFixed(0)})`)
              .join(" · "),
          },
        ]
      : []),
    ...(mrrTrend < -2
      ? [
          {
            kind: "revenue" as const,
            title: `MRR down ${Math.abs(mrrTrend).toFixed(1)}% week over week`,
            detail: `Now $${mrrNow.toFixed(0)} versus $${mrrPrev.toFixed(0)} last week`,
          },
        ]
      : []),
    ...(customers.data ?? [])
      .filter((c) => c.status === "active" && c.health_score < 55)
      .slice(0, 2)
      .map((c) => ({
        kind: "churn" as const,
        title: `Churn risk: ${c.name}`,
        detail: `Health ${c.health_score}/100 · $${Number(c.mrr).toFixed(0)} MRR at stake`,
      })),
  ];

  const followUps = staleDeals.slice(0, 5).map((d) => ({
    id: d.id,
    name: d.name,
    value: Number(d.value),
    days: daysBetween(d.updated_at),
    stage: d.stage,
  }));

  // ---- One grounded AI insight over retrieved memory ----
  const retrievalQuery = [
    "What is the single highest-leverage action for the founder right now?",
    followUps.map((f) => f.name).join(", "),
    priorities.slice(0, 5).map((p) => p.title).join(", "),
  ].join(" ");
  const retrieved = await retrieveMemories(supabase, orgId, retrievalQuery, 6);

  let insight = {
    headline: "Capture more company context to unlock sharper guidance.",
    body: "Founder Brain grounds every answer in your memories, meetings and pipeline. Add documents, meetings or decisions and the insight here becomes specific to your business.",
    action: "Open Knowledge Base",
    citedMemoryIds: [] as string[],
  };

  try {
    const { text, tokensIn, tokensOut } = await completeJson(
      [
        "You are Founder Brain, the intelligence layer of FounderOS — an AI COO for a founder.",
        "Produce ONE decisive insight about the highest-leverage action right now.",
        "Ground it in the retrieved company memory and live state provided. Never invent numbers.",
        'Reply as JSON: {"headline": string, "body": string, "action": string}.',
        "headline: max 90 chars, imperative. body: 2 short sentences citing concrete evidence. action: a 2-4 word button label.",
      ].join(" "),
      [
        `## Retrieved company memory\n${formatMemoryBlock(retrieved)}`,
        `## Live state\nMRR $${mrrNow.toFixed(0)} (${mrrTrend.toFixed(1)}% WoW) · open pipeline $${openDeals
          .reduce((s, d) => s + Number(d.value), 0)
          .toFixed(0)} across ${openDeals.length} deals · ${priorities.length} open tasks · ${overdue.length} overdue`,
        `## Stalled follow-ups\n${followUps.map((f) => `${f.name} ($${f.value.toFixed(0)}), silent ${f.days}d, stage ${f.stage}`).join("\n") || "none"}`,
        `## Top priorities\n${priorities.slice(0, 6).map((p) => `${p.title} [${p.priority}${p.dueDate ? `, due ${p.dueDate}` : ""}]`).join("\n") || "none"}`,
        `## Risks\n${risks.map((r) => `${r.title} — ${r.detail}`).join("\n") || "none"}`,
      ].join("\n\n"),
    );
    const obj = parseJsonObject(text);
    if (typeof obj["headline"] === "string" && obj["headline"].length > 0) {
      insight = {
        headline: obj["headline"] as string,
        body: typeof obj["body"] === "string" ? (obj["body"] as string) : insight.body,
        action: typeof obj["action"] === "string" ? (obj["action"] as string) : "Ask Founder Brain",
        citedMemoryIds: retrieved.map((m) => m.id),
      };
    }
    await logAiUsage(supabase, {
      orgId,
      userId,
      surface: "founder_brief",
      tokensIn,
      tokensOut,
    });
  } catch (error) {
    console.error("founder brief insight failed", error);
  }

  return {
    greetingCounts: {
      decisions: (decisions.data ?? []).filter((d) => d.status === "draft").length,
      priorities: priorities.filter((p) => p.score >= 60).length,
      opportunities: opportunities.length,
      followUps: followUps.length,
      risks: risks.length,
    },
    insight,
    memories: retrieved,
    memoryCount: memories.count ?? 0,
    priorities: priorities.slice(0, 8),
    meetings: upcomingMeetings,
    recentMeetings: (meetings.data ?? []).slice(0, 3),
    followUps,
    opportunities,
    risks,
    decisions: decisions.data ?? [],
    documents: docs.data ?? [],
    notifications: notifications.data ?? [],
    metrics: {
      mrr: mrrNow,
      mrrTrend,
      pipeline: openDeals.reduce((s, d) => s + Number(d.value), 0),
      weighted: openDeals.reduce((s, d) => s + (Number(d.value) * d.probability) / 100, 0),
      openTasks: priorities.length,
      overdue: overdue.length,
      activeCustomers: (customers.data ?? []).filter((c) => c.status === "active").length,
    },
  };
}

// ---------------------------------------------------------------------------
// Decision Copilot
// ---------------------------------------------------------------------------

export type DecisionAnalysis = {
  verdict: "proceed" | "do_not_proceed" | "need_more_information";
  confidence: number;
  recommendation: string;
  reasoning: string[];
  risks: string[];
  upside: string[];
  alternative: string;
  nextAction: string;
  expectedOutcome: string;
  citedMemoryIds: string[];
};

const VERDICTS = ["proceed", "do_not_proceed", "need_more_information"] as const;

function stringList(value: unknown, max = 5) {
  return Array.isArray(value)
    ? value.filter((v): v is string => typeof v === "string" && v.length > 0).slice(0, max)
    : [];
}

export async function analyzeDecision(
  supabase: Client,
  orgId: string,
  userId: string,
  input: { question: string; context?: string; options?: string },
): Promise<DecisionAnalysis> {
  const retrieved = await retrieveMemories(
    supabase,
    orgId,
    [input.question, input.context ?? "", input.options ?? ""].join(" "),
    8,
  );

  const [{ data: metric }, { data: deals }, { data: pastDecisions }, { data: customers }] =
    await Promise.all([
      supabase
        .from("analytics_daily")
        .select("mrr, revenue, active_users")
        .eq("org_id", orgId)
        .order("day", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase.from("deals").select("name, value, stage, probability").eq("org_id", orgId).limit(12),
      supabase
        .from("decisions")
        .select("question, verdict, recommendation, expected_outcome, decided_at")
        .eq("org_id", orgId)
        .eq("status", "decided")
        .order("decided_at", { ascending: false })
        .limit(6),
      supabase.from("customers").select("mrr, status").eq("org_id", orgId),
    ]);

  const activeMrr = (customers ?? [])
    .filter((c) => c.status === "active")
    .reduce((s, c) => s + Number(c.mrr), 0);

  const { text, tokensIn, tokensOut } = await completeJson(
    [
      "You are the FounderOS Decision Copilot. You advise a founder on a concrete business decision.",
      "Use ONLY the supplied company memory, metrics, pipeline and prior decisions as evidence. Never fabricate figures.",
      "Be direct: a founder needs a verdict, not hedging. If evidence is genuinely insufficient, say need_more_information and name exactly what is missing.",
      'Reply as JSON: {"verdict": "proceed"|"do_not_proceed"|"need_more_information", "confidence": number 0-100, "recommendation": string, "reasoning": string[], "risks": string[], "upside": string[], "alternative": string, "nextAction": string, "expectedOutcome": string}.',
      "reasoning/risks/upside: 3-5 short evidence-led bullets each. recommendation: one sentence.",
    ].join(" "),
    [
      `## Decision\n${input.question}`,
      input.context ? `## Founder context\n${input.context}` : "",
      input.options ? `## Options under consideration\n${input.options}` : "",
      `## Retrieved company memory\n${formatMemoryBlock(retrieved)}`,
      `## Financial position\nCurrent MRR $${Number(metric?.mrr ?? 0).toFixed(0)} · recurring revenue from active customers $${activeMrr.toFixed(0)}/mo · active users ${metric?.active_users ?? 0}`,
      `## Pipeline\n${(deals ?? []).map((d) => `${d.name}: $${Number(d.value).toFixed(0)} (${d.stage}, ${d.probability}%)`).join("\n") || "none"}`,
      `## Prior decisions\n${(pastDecisions ?? []).map((d) => `${d.question} → ${d.verdict}${d.expected_outcome ? ` (expected: ${d.expected_outcome})` : ""}`).join("\n") || "none recorded"}`,
    ]
      .filter(Boolean)
      .join("\n\n"),
  );

  await logAiUsage(supabase, { orgId, userId, surface: "decision_copilot", tokensIn, tokensOut });

  const obj = parseJsonObject(text);
  const verdictRaw = obj["verdict"];
  const confidence = Number(obj["confidence"]);

  return {
    verdict: (VERDICTS as readonly string[]).includes(verdictRaw as string)
      ? (verdictRaw as DecisionAnalysis["verdict"])
      : "need_more_information",
    confidence: Number.isFinite(confidence) ? Math.max(0, Math.min(100, Math.round(confidence))) : 50,
    recommendation:
      typeof obj["recommendation"] === "string"
        ? (obj["recommendation"] as string)
        : "The model did not return a recommendation — try rephrasing the decision.",
    reasoning: stringList(obj["reasoning"]),
    risks: stringList(obj["risks"]),
    upside: stringList(obj["upside"]),
    alternative: typeof obj["alternative"] === "string" ? (obj["alternative"] as string) : "",
    nextAction: typeof obj["nextAction"] === "string" ? (obj["nextAction"] as string) : "",
    expectedOutcome:
      typeof obj["expectedOutcome"] === "string" ? (obj["expectedOutcome"] as string) : "",
    citedMemoryIds: retrieved.map((m) => m.id),
  };
}

/** Persists a decision and writes it back into Founder Brain memory. */
export async function commitDecision(
  supabase: Client,
  orgId: string,
  userId: string,
  input: {
    question: string;
    context?: string;
    options?: string;
    analysis: DecisionAnalysis;
    createTask: boolean;
  },
) {
  const { data: decision, error } = await supabase
    .from("decisions")
    .insert({
      org_id: orgId,
      question: input.question,
      context: input.context ?? null,
      options: input.options ?? null,
      recommendation: input.analysis.recommendation,
      verdict: input.analysis.verdict,
      confidence: input.analysis.confidence,
      reasoning: input.analysis.reasoning,
      risks: input.analysis.risks,
      upside: input.analysis.upside,
      alternative: input.analysis.alternative || null,
      next_action: input.analysis.nextAction || null,
      expected_outcome: input.analysis.expectedOutcome || null,
      status: "decided",
      decided_at: new Date().toISOString(),
      cited_memory_ids: input.analysis.citedMemoryIds,
      created_by: userId,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);

  const memoryContent = [
    `Decision: ${input.question}`,
    `Verdict: ${input.analysis.verdict} (${input.analysis.confidence}% confidence)`,
    `Recommendation: ${input.analysis.recommendation}`,
    input.analysis.reasoning.length ? `Reasoning: ${input.analysis.reasoning.join("; ")}` : "",
    input.analysis.expectedOutcome ? `Expected outcome: ${input.analysis.expectedOutcome}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  let embedding: number[] | null = null;
  try {
    embedding = await embedText(memoryContent);
  } catch (embedError) {
    console.error("decision memory embedding failed", embedError);
  }

  await supabase.from("memories").insert({
    org_id: orgId,
    source: "note",
    source_id: decision.id,
    title: `Decision — ${input.question.slice(0, 80)}`,
    content: memoryContent,
    importance: 5,
    created_by: userId,
    ...(embedding ? { embedding: embedding as unknown as string } : {}),
    metadata: { kind: "decision", decision_id: decision.id },
  });

  await supabase.from("activities").insert({
    org_id: orgId,
    actor_id: userId,
    entity_type: "decision",
    entity_id: decision.id,
    kind: "decision_recorded",
    summary: `Decision recorded: ${input.question.slice(0, 120)}`,
  });

  let taskId: string | null = null;
  if (input.createTask && input.analysis.nextAction) {
    const { data: task } = await supabase
      .from("tasks")
      .insert({
        org_id: orgId,
        title: input.analysis.nextAction.slice(0, 160),
        description: `From decision: ${input.question}`,
        status: "todo",
        priority: input.analysis.confidence >= 70 ? "high" : "medium",
        assignee_id: userId,
        source: "decision",
        source_id: decision.id,
        ai_generated: true,
        ai_priority_score: Math.max(55, input.analysis.confidence),
        ai_priority_reason: "Next action from a recorded founder decision",
      })
      .select("id")
      .single();
    taskId = task?.id ?? null;
  }

  return { decisionId: decision.id, taskId };
}

export async function loadDecisions(supabase: Client, orgId: string) {
  const { data, error } = await supabase
    .from("decisions")
    .select(
      "id, question, context, recommendation, verdict, confidence, reasoning, risks, upside, alternative, next_action, expected_outcome, status, decided_at, created_at",
    )
    .eq("org_id", orgId)
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) throw new Error(error.message);
  return data ?? [];
}

// ---------------------------------------------------------------------------
// Global search across every FounderOS surface
// ---------------------------------------------------------------------------

export type SearchHit = {
  id: string;
  type: "task" | "deal" | "lead" | "company" | "customer" | "meeting" | "document" | "memory" | "decision";
  title: string;
  detail: string;
  to: string;
};

export async function globalSearch(supabase: Client, orgId: string, query: string) {
  const q = query.trim();
  if (q.length < 2) return { hits: [] as SearchHit[], semantic: [] as RetrievedMemory[] };
  const like = `%${q}%`;

  const [tasks, deals, leads, companies, customers, meetings, documents, decisions] =
    await Promise.all([
      supabase.from("tasks").select("id, title, status, priority").eq("org_id", orgId).ilike("title", like).limit(5),
      supabase.from("deals").select("id, name, value, stage").eq("org_id", orgId).ilike("name", like).limit(5),
      supabase.from("leads").select("id, full_name, status, score").eq("org_id", orgId).ilike("full_name", like).limit(5),
      supabase.from("companies").select("id, name, industry").eq("org_id", orgId).ilike("name", like).limit(5),
      supabase.from("customers").select("id, name, mrr, status").eq("org_id", orgId).ilike("name", like).limit(5),
      supabase.from("meetings").select("id, title, starts_at").eq("org_id", orgId).ilike("title", like).limit(5),
      supabase.from("documents").select("id, title, status").eq("org_id", orgId).ilike("title", like).limit(5),
      supabase.from("decisions").select("id, question, verdict, confidence").eq("org_id", orgId).ilike("question", like).limit(5),
    ]);

  const hits: SearchHit[] = [
    ...(tasks.data ?? []).map((t) => ({
      id: t.id,
      type: "task" as const,
      title: t.title,
      detail: `${t.status} · ${t.priority}`,
      to: "/tasks",
    })),
    ...(deals.data ?? []).map((d) => ({
      id: d.id,
      type: "deal" as const,
      title: d.name,
      detail: `$${Number(d.value).toFixed(0)} · ${d.stage}`,
      to: "/crm",
    })),
    ...(leads.data ?? []).map((l) => ({
      id: l.id,
      type: "lead" as const,
      title: l.full_name,
      detail: `${l.status} · score ${l.score}`,
      to: "/crm",
    })),
    ...(companies.data ?? []).map((c) => ({
      id: c.id,
      type: "company" as const,
      title: c.name,
      detail: c.industry ?? "Company",
      to: "/crm",
    })),
    ...(customers.data ?? []).map((c) => ({
      id: c.id,
      type: "customer" as const,
      title: c.name,
      detail: `${c.status} · $${Number(c.mrr).toFixed(0)} MRR`,
      to: "/crm",
    })),
    ...(meetings.data ?? []).map((m) => ({
      id: m.id,
      type: "meeting" as const,
      title: m.title,
      detail: new Date(m.starts_at).toLocaleString(),
      to: "/meetings",
    })),
    ...(documents.data ?? []).map((d) => ({
      id: d.id,
      type: "document" as const,
      title: d.title,
      detail: d.status,
      to: "/knowledge",
    })),
    ...(decisions.data ?? []).map((d) => ({
      id: d.id,
      type: "decision" as const,
      title: d.question,
      detail: `${d.verdict} · ${d.confidence}%`,
      to: "/decisions",
    })),
  ];

  // Natural-language layer: semantic memory retrieval alongside literal matches.
  const semantic = await retrieveMemories(supabase, orgId, q, 5);

  return { hits, semantic };
}

// ---------------------------------------------------------------------------
// AI usage dashboard
// ---------------------------------------------------------------------------

export async function loadAiUsage(supabase: Client, orgId: string) {
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const [{ data: rows }, { data: runs }] = await Promise.all([
    supabase
      .from("ai_usage")
      .select("id, surface, agent_key, model, tokens_in, tokens_out, tokens_total, estimated_cost, created_at")
      .eq("org_id", orgId)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("agent_runs")
      .select("id, agent_key, tokens_used, status, created_at")
      .eq("org_id", orgId)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  const usage = rows ?? [];
  const bySurface = new Map<string, { surface: string; requests: number; tokens: number; cost: number }>();
  const byDay = new Map<string, { day: string; tokens: number; cost: number }>();

  for (const row of usage) {
    const key = row.surface;
    const entry = bySurface.get(key) ?? { surface: key, requests: 0, tokens: 0, cost: 0 };
    entry.requests += 1;
    entry.tokens += row.tokens_total;
    entry.cost += Number(row.estimated_cost);
    bySurface.set(key, entry);

    const day = row.created_at.slice(0, 10);
    const dayEntry = byDay.get(day) ?? { day, tokens: 0, cost: 0 };
    dayEntry.tokens += row.tokens_total;
    dayEntry.cost += Number(row.estimated_cost);
    byDay.set(day, dayEntry);
  }

  return {
    totals: {
      requests: usage.length,
      tokens: usage.reduce((s, r) => s + r.tokens_total, 0),
      cost: usage.reduce((s, r) => s + Number(r.estimated_cost), 0),
      agentRuns: (runs ?? []).length,
      agentTokens: (runs ?? []).reduce((s, r) => s + r.tokens_used, 0),
    },
    bySurface: [...bySurface.values()].sort((a, b) => b.tokens - a.tokens),
    byDay: [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day)),
    recent: usage.slice(0, 25),
    runs: runs ?? [],
  };
}
