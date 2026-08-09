import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Founder Brain: the retrieval + reasoning layer behind every FounderOS surface. */
export const getFounderBrief = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const { loadFounderBrief } = await import("./founder-brain.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    return {
      workspace,
      brief: await loadFounderBrief(context.supabase, workspace.orgId, context.userId),
    };
  });

export const runGlobalSearch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { query: string }) => input)
  .handler(async ({ context, data }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const { globalSearch } = await import("./founder-brain.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    return globalSearch(context.supabase, workspace.orgId, data.query);
  });

export const getDecisions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const { loadDecisions } = await import("./founder-brain.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    return { workspace, decisions: await loadDecisions(context.supabase, workspace.orgId) };
  });

export const askDecisionCopilot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { question: string; context?: string; options?: string }) => {
    if (!input.question || input.question.trim().length < 8) {
      throw new Error("Describe the decision in at least a few words.");
    }
    return {
      question: input.question.trim().slice(0, 500),
      ...(input.context ? { context: input.context.slice(0, 4000) } : {}),
      ...(input.options ? { options: input.options.slice(0, 2000) } : {}),
    };
  })
  .handler(async ({ context, data }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const { analyzeDecision } = await import("./founder-brain.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    return {
      analysis: await analyzeDecision(context.supabase, workspace.orgId, context.userId, data),
    };
  });

export const recordDecision = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      question: string;
      context?: string;
      options?: string;
      createTask?: boolean;
      analysis: import("./founder-brain.server").DecisionAnalysis;
    }) => input,
  )
  .handler(async ({ context, data }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const { commitDecision } = await import("./founder-brain.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    if (!["owner", "admin", "manager"].includes(workspace.role)) {
      throw new Error("Only owners, admins and managers can record decisions.");
    }
    return commitDecision(context.supabase, workspace.orgId, context.userId, {
      question: data.question,
      ...(data.context ? { context: data.context } : {}),
      ...(data.options ? { options: data.options } : {}),
      analysis: data.analysis,
      createTask: data.createTask ?? false,
    });
  });

export const getAiUsage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const { loadAiUsage } = await import("./founder-brain.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    return { workspace, usage: await loadAiUsage(context.supabase, workspace.orgId) };
  });
