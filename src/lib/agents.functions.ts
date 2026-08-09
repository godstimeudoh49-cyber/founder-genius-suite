import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

type AgentKey = Database["public"]["Enums"]["agent_key"];
type Schedule = "manual" | "daily" | "weekly";

/** Roles allowed to run agents and edit automation for their organisation. */
const AGENT_OPERATOR_ROLES = ["owner", "admin", "manager"] as const;

function assertAgentOperator(role: string) {
  if (!(AGENT_OPERATOR_ROLES as readonly string[]).includes(role)) {
    throw new Error(
      "Only workspace owners, admins and managers can run agents or change automation schedules.",
    );
  }
}

export const getAgentsWorkspace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const { loadAgentsWorkspace } = await import("./agents.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    return {
      workspace,
      canManageAgents: (AGENT_OPERATOR_ROLES as readonly string[]).includes(workspace.role),
      ...(await loadAgentsWorkspace(context.supabase, workspace.orgId)),
    };
  });

export const runAgentNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { agentKey: AgentKey; instruction?: string }) => input)
  .handler(async ({ context, data }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const { runAgent } = await import("./agents.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    assertAgentOperator(workspace.role);
    const result = await runAgent(
      context.supabase,
      workspace.orgId,
      context.userId,
      data.agentKey,
      data.instruction,
    );
    return { runId: result.runId, output: result.output, tokens: result.tokens };
  });


export const updateAgentAutomation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { agentKey: AgentKey; schedule?: Schedule; enabled?: boolean; objective?: string }) => input,
  )
  .handler(async ({ context, data }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const { setAgentAutomation } = await import("./agents.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    assertAgentOperator(workspace.role);
    const patch: { schedule?: Schedule; enabled?: boolean; objective?: string } = {};
    if (data.schedule) patch.schedule = data.schedule;
    if (typeof data.enabled === "boolean") patch.enabled = data.enabled;
    if (typeof data.objective === "string") patch.objective = data.objective;
    return setAgentAutomation(context.supabase, workspace.orgId, data.agentKey, patch);
  });

export const getWeeklyRevenue = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("weekly_revenue")
      .select(
        "week_start, week_end, revenue, mrr_end, deals_won, deals_won_value, new_customers, churned_customers",
      )
      .eq("org_id", workspace.orgId)
      .order("week_start", { ascending: false })
      .limit(12);
    if (error) throw new Error(error.message);
    return { weekly: (data ?? []).slice().reverse() };
  });
