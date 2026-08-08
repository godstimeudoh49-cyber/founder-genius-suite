import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { CHAT_MODEL, embedText, requireGatewayKey } from "./ai-gateway.server";

type Client = SupabaseClient<Database>;
type Enums = Database["public"]["Enums"];
export type AgentKey = Enums["agent_key"];
export type Schedule = "manual" | "daily" | "weekly";

export type AgentPlan = {
  summary: string;
  insights: string[];
  actions: Array<{ title: string; priority: Enums["task_priority"]; dueInDays: number }>;
  memory: { title: string; content: string } | null;
};

const FALLBACK_PRIORITIES: Enums["task_priority"][] = ["low", "medium", "high", "urgent"];

/** Non-streaming JSON completion through the Lovable AI Gateway. */
async function completeJson(system: string, user: string) {
  const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Lovable-API-Key": requireGatewayKey(),
      "X-Lovable-AIG-SDK": "fetch",
    },
    body: JSON.stringify({
      model: CHAT_MODEL,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    if (response.status === 429) throw new Error("AI rate limit reached — try again in a moment.");
    if (response.status === 402) throw new Error("AI credits exhausted for this workspace.");
    throw new Error(`AI request failed (${response.status}): ${body.slice(0, 300)}`);
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { total_tokens?: number };
  };
  return {
    text: payload.choices?.[0]?.message?.content ?? "",
    tokens: payload.usage?.total_tokens ?? 0,
  };
}

function parsePlan(raw: string): AgentPlan {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    json = start >= 0 && end > start ? JSON.parse(raw.slice(start, end + 1)) : {};
  }
  const obj = (json ?? {}) as Record<string, unknown>;
  const actionsRaw = Array.isArray(obj["actions"]) ? (obj["actions"] as unknown[]) : [];

  return {
    summary: typeof obj["summary"] === "string" ? obj["summary"] : "No summary returned.",
    insights: Array.isArray(obj["insights"])
      ? (obj["insights"] as unknown[]).filter((i): i is string => typeof i === "string").slice(0, 6)
      : [],
    actions: actionsRaw
      .map((entry) => {
        const a = (entry ?? {}) as Record<string, unknown>;
        const title = typeof a["title"] === "string" ? a["title"].slice(0, 160) : "";
        const priority = FALLBACK_PRIORITIES.includes(a["priority"] as Enums["task_priority"])
          ? (a["priority"] as Enums["task_priority"])
          : "medium";
        const due = Number(a["dueInDays"]);
        return { title, priority, dueInDays: Number.isFinite(due) ? Math.min(Math.max(due, 0), 60) : 7 };
      })
      .filter((a) => a.title.length > 2)
      .slice(0, 5),
    memory:
      obj["memory"] && typeof obj["memory"] === "object"
        ? {
            title: String((obj["memory"] as Record<string, unknown>)["title"] ?? "Agent briefing").slice(0, 160),
            content: String((obj["memory"] as Record<string, unknown>)["content"] ?? "").slice(0, 4000),
          }
        : null,
  };
}

function renderPlan(plan: AgentPlan) {
  const lines = [plan.summary.trim(), ""];
  if (plan.insights.length) {
    lines.push("**Key insights**");
    plan.insights.forEach((i) => lines.push(`- ${i}`));
    lines.push("");
  }
  if (plan.actions.length) {
    lines.push("**Actions created**");
    plan.actions.forEach((a) => lines.push(`- ${a.title} _(${a.priority}, due in ${a.dueInDays}d)_`));
  }
  return lines.join("\n").trim();
}

async function gatherContext(supabase: Client, orgId: string) {
  const [metrics, weekly, deals, tasks, memories, customers] = await Promise.all([
    supabase
      .from("analytics_daily")
      .select("day, mrr, revenue, active_users, new_customers, churned_customers")
      .eq("org_id", orgId)
      .order("day", { ascending: false })
      .limit(14),
    supabase
      .from("weekly_revenue")
      .select("week_start, week_end, revenue, mrr_end, deals_won, deals_won_value, new_customers, churned_customers")
      .eq("org_id", orgId)
      .order("week_start", { ascending: false })
      .limit(6),
    supabase
      .from("deals")
      .select("name, value, stage, probability, expected_close")
      .eq("org_id", orgId)
      .order("value", { ascending: false })
      .limit(15),
    supabase
      .from("tasks")
      .select("title, status, priority, due_date")
      .eq("org_id", orgId)
      .neq("status", "done")
      .limit(20),
    supabase
      .from("memories")
      .select("title, content, source")
      .eq("org_id", orgId)
      .order("importance", { ascending: false })
      .limit(8),
    supabase.from("customers").select("name, status, mrr").eq("org_id", orgId).limit(15),
  ]);

  const latest = metrics.data?.[0];
  const week = weekly.data ?? [];

  return [
    `## Live metrics\nMRR: $${latest?.mrr ?? 0} | Revenue (latest day): $${latest?.revenue ?? 0} | Active users: ${latest?.active_users ?? 0}`,
    `## Weekly revenue (most recent first)\n${
      week
        .map(
          (w) =>
            `${w.week_start} → ${w.week_end}: revenue $${w.revenue}, MRR end $${w.mrr_end}, deals won ${w.deals_won} ($${w.deals_won_value}), +${w.new_customers}/-${w.churned_customers} customers`,
        )
        .join("\n") || "no weekly history yet"
    }`,
    `## Pipeline\n${(deals.data ?? []).map((d) => `${d.name}: $${d.value} @ ${d.stage} (${d.probability}%)`).join("; ") || "empty"}`,
    `## Open tasks\n${(tasks.data ?? []).map((t) => `${t.title} [${t.status}/${t.priority}${t.due_date ? ` due ${t.due_date}` : ""}]`).join("; ") || "none"}`,
    `## Customers\n${(customers.data ?? []).map((c) => `${c.name} (${c.status}, $${c.mrr} MRR)`).join("; ") || "none"}`,
    `## Company memory\n${(memories.data ?? []).map((m) => `(${m.source}) ${m.title ?? ""}: ${m.content}`).join("\n") || "empty"}`,
  ].join("\n\n");
}

export async function loadAgentsWorkspace(supabase: Client, orgId: string) {
  const [agents, runs, weekly] = await Promise.all([
    supabase
      .from("agents")
      .select("id, key, name, description, objective, schedule, enabled, last_run_at, temperature")
      .eq("org_id", orgId)
      .order("key", { ascending: true }),
    supabase
      .from("agent_runs")
      .select("id, agent_key, input, output, status, tokens_used, created_at")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false })
      .limit(30),
    supabase
      .from("weekly_revenue")
      .select("week_start, week_end, revenue, mrr_end, deals_won, deals_won_value, new_customers, churned_customers")
      .eq("org_id", orgId)
      .order("week_start", { ascending: false })
      .limit(12),
  ]);

  if (agents.error) throw new Error(agents.error.message);
  return {
    agents: agents.data ?? [],
    runs: runs.data ?? [],
    weekly: (weekly.data ?? []).slice().reverse(),
  };
}

export async function setAgentAutomation(
  supabase: Client,
  orgId: string,
  agentKey: AgentKey,
  patch: { schedule?: Schedule; enabled?: boolean; objective?: string },
) {
  const { error } = await supabase
    .from("agents")
    .update(patch)
    .eq("org_id", orgId)
    .eq("key", agentKey);
  if (error) throw new Error(error.message);
  return { ok: true };
}

/** Runs one agent end to end: context → plan → tasks + memory + run log. */
export async function runAgent(
  supabase: Client,
  orgId: string,
  userId: string | null,
  agentKey: AgentKey,
  extraInstruction?: string,
) {
  const { data: agent, error: agentError } = await supabase
    .from("agents")
    .select("key, name, system_prompt, objective, enabled")
    .eq("org_id", orgId)
    .eq("key", agentKey)
    .maybeSingle();
  if (agentError) throw new Error(agentError.message);
  if (!agent) throw new Error("Agent not found for this workspace");

  const objective = extraInstruction?.trim() || agent.objective || "Review the business and propose next actions.";

  const { data: run, error: runError } = await supabase
    .from("agent_runs")
    .insert({
      org_id: orgId,
      agent_key: agentKey,
      input: objective,
      status: "running",
      created_by: userId,
    })
    .select("id")
    .single();
  if (runError) throw new Error(runError.message);

  try {
    const context = await gatherContext(supabase, orgId);
    const system = [
      agent.system_prompt ?? `You are the ${agent.name} inside FounderOS, an autonomous operating system for this company.`,
      "You are running as an automation, not a chat. Analyse the company state and return a json object with exactly these keys:",
      `{"summary": string, "insights": string[], "actions": [{"title": string, "priority": "low"|"medium"|"high"|"urgent", "dueInDays": number}], "memory": {"title": string, "content": string}}`,
      "Rules: at most 4 insights and 3 actions. Actions must be concrete, owner-ready and reference real numbers, deals, customers or tasks from the context. Never invent data. memory.content is a durable briefing worth remembering next week. Respond with json only.",
    ].join("\n");

    const { text, tokens } = await completeJson(system, `Objective: ${objective}\n\n${context}`);
    const plan = parsePlan(text);
    const output = renderPlan(plan);

    // Apply actions as real tasks.
    if (plan.actions.length) {
      const rows = plan.actions.map((action) => ({
        org_id: orgId,
        title: action.title,
        description: `Created by ${agent.name} automation.`,
        status: "todo" as Enums["task_status"],
        priority: action.priority,
        due_date: new Date(Date.now() + action.dueInDays * 86_400_000).toISOString().slice(0, 10),
        ...(userId ? { assignee_id: userId } : {}),
      }));

      const { error } = await supabase.from("tasks").insert(rows);
      if (error) console.error("[agents] task insert failed", error);
    }

    // Persist the briefing into long-term memory (with embedding when possible).
    if (plan.memory && plan.memory.content.length > 20) {
      let embedding: string | null = null;
      try {
        embedding = JSON.stringify(await embedText(plan.memory.content));
      } catch (error) {
        console.error("[agents] embedding failed", error);
      }
      const { error } = await supabase.from("memories").insert({
        org_id: orgId,
        source: "chat",
        title: `${agent.name}: ${plan.memory.title}`,
        content: plan.memory.content,
        importance: 4,
        embedding,
        created_by: userId,
      });
      if (error) console.error("[agents] memory insert failed", error);
    }

    await supabase
      .from("agent_runs")
      .update({ status: "succeeded", output, tokens_used: tokens })
      .eq("id", run.id);

    await supabase.from("agents").update({ last_run_at: new Date().toISOString() }).eq("org_id", orgId).eq("key", agentKey);

    await supabase.from("activities").insert({
      org_id: orgId,
      actor_id: userId,
      entity_type: "agent_run",
      entity_id: run.id,
      kind: "automation",
      summary: `${agent.name} ran an automation and created ${plan.actions.length} task(s).`,
    });

    if (userId) {
      await supabase.from("notifications").insert({
        org_id: orgId,
        user_id: userId,
        title: `${agent.name} completed a run`,
        body: plan.summary.slice(0, 200),
      });
    }


    return { runId: run.id, output, plan, tokens };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Agent run failed";
    await supabase.from("agent_runs").update({ status: "failed", output: message }).eq("id", run.id);
    throw new Error(message);
  }
}

/** Runs every agent whose schedule is due. Used by the scheduled automation endpoint. */
export async function runDueAutomations(supabase: Client, now = new Date()) {
  const isWeeklySlot = now.getUTCDay() === 1; // Mondays for weekly agents
  const { data: agents, error } = await supabase
    .from("agents")
    .select("org_id, key, schedule, enabled, last_run_at")
    .eq("enabled", true)
    .in("schedule", ["daily", "weekly"]);
  if (error) throw new Error(error.message);

  const results: Array<{ orgId: string; agentKey: string; status: "succeeded" | "skipped" | "failed"; error?: string }> = [];

  for (const agent of agents ?? []) {
    const schedule = agent.schedule as Schedule;
    const last = agent.last_run_at ? new Date(agent.last_run_at) : null;
    const hours = last ? (now.getTime() - last.getTime()) / 3_600_000 : Infinity;
    const due = schedule === "daily" ? hours >= 20 : isWeeklySlot && hours >= 144;

    if (!due) {
      results.push({ orgId: agent.org_id, agentKey: agent.key, status: "skipped" });
      continue;
    }

    try {
      await runAgent(supabase, agent.org_id, null, agent.key as AgentKey);
      results.push({ orgId: agent.org_id, agentKey: agent.key, status: "succeeded" });
    } catch (runError) {
      results.push({
        orgId: agent.org_id,
        agentKey: agent.key,
        status: "failed",
        error: runError instanceof Error ? runError.message : "unknown",
      });
    }
  }

  return results;
}
