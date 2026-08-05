import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

export const getWorkspace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { loadWorkspace } = await import("./workspace.server");
    return loadWorkspace(context.supabase, context.userId);
  });

export const getDashboard = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { loadWorkspace, loadDashboard } = await import("./workspace.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    const dashboard = await loadDashboard(context.supabase, workspace.orgId);
    return { workspace, ...dashboard };
  });

export const getConversations = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { loadWorkspace, loadConversations } = await import("./workspace.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    return { workspace, conversations: await loadConversations(context.supabase, workspace.orgId) };
  });

export const getConversation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { conversationId: string }) => input)
  .handler(async ({ context, data }) => {
    const { loadWorkspace, loadMessages, loadConversations } = await import("./workspace.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    const [messages, conversations] = await Promise.all([
      loadMessages(context.supabase, workspace.orgId, data.conversationId),
      loadConversations(context.supabase, workspace.orgId),
    ]);
    return { workspace, conversations, messages };
  });

export const createConversation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { agentKey?: Database["public"]["Enums"]["agent_key"] }) => input)
  .handler(async ({ context, data }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    const { data: row, error } = await context.supabase
      .from("conversations")
      .insert({
        org_id: workspace.orgId,
        agent_key: data.agentKey ?? "ceo",
        created_by: context.userId,
        title: "New conversation",
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { conversationId: row.id };
  });
