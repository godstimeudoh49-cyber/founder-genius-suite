import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

type Client = SupabaseClient<Database>;

export type WorkspaceContext = {
  orgId: string;
  orgName: string;
  plan: string;
  role: string;
  fullName: string | null;
  email: string | null;
};

export async function loadWorkspace(supabase: Client, userId: string): Promise<WorkspaceContext> {
  const { data: orgId, error: bootstrapError } = await supabase.rpc("bootstrap_workspace", {});

  if (bootstrapError) throw new Error(bootstrapError.message);
  if (!orgId) throw new Error("Workspace could not be initialised");

  const [{ data: org, error: orgError }, { data: member }, { data: profile }] = await Promise.all([
    supabase.from("organizations").select("id, name, plan").eq("id", orgId).maybeSingle(),
    supabase.from("org_members").select("role").eq("org_id", orgId).eq("user_id", userId).maybeSingle(),
    supabase.from("profiles").select("full_name, email").eq("id", userId).maybeSingle(),
  ]);
  if (orgError) throw new Error(orgError.message);

  return {
    orgId,
    orgName: org?.name ?? "Workspace",
    plan: org?.plan ?? "trial",
    role: member?.role ?? "member",
    fullName: profile?.full_name ?? null,
    email: profile?.email ?? null,
  };
}

export async function loadDashboard(supabase: Client, orgId: string) {
  const [metrics, tasks, deals, meetings, notifications, activities, memories, customers] =
    await Promise.all([
      supabase
        .from("analytics_daily")
        .select("day, mrr, revenue, active_users, ai_tokens, storage_mb, new_customers, churned_customers")
        .eq("org_id", orgId)
        .order("day", { ascending: true })
        .limit(90),
      supabase
        .from("tasks")
        .select("id, title, status, priority, due_date, project_id")
        .eq("org_id", orgId)
        .order("due_date", { ascending: true })
        .limit(200),
      supabase
        .from("deals")
        .select("id, name, value, stage, probability, expected_close")
        .eq("org_id", orgId)
        .order("value", { ascending: false })
        .limit(100),
      supabase
        .from("meetings")
        .select("id, title, starts_at, duration_minutes, summary")
        .eq("org_id", orgId)
        .order("starts_at", { ascending: false })
        .limit(5),
      supabase
        .from("notifications")
        .select("id, title, body, kind, read_at, created_at")
        .eq("org_id", orgId)
        .order("created_at", { ascending: false })
        .limit(8),
      supabase
        .from("activities")
        .select("id, summary, kind, entity_type, created_at")
        .eq("org_id", orgId)
        .order("created_at", { ascending: false })
        .limit(8),
      supabase.from("memories").select("id", { count: "exact", head: true }).eq("org_id", orgId),
      supabase.from("customers").select("mrr, status").eq("org_id", orgId),
    ]);

  const series = (metrics.data ?? []).map((row) => ({
    day: row.day,
    mrr: Number(row.mrr),
    revenue: Number(row.revenue),
    activeUsers: row.active_users,
    aiTokens: row.ai_tokens,
  }));

  const latest = series.at(-1);
  const previous = series.at(-31) ?? series[0];
  const mrr = latest?.mrr ?? 0;
  const mrrDelta = previous?.mrr ? ((mrr - previous.mrr) / previous.mrr) * 100 : 0;

  const dealRows = deals.data ?? [];
  const openDeals = dealRows.filter((d) => d.stage !== "won" && d.stage !== "lost");
  const taskRows = tasks.data ?? [];

  return {
    series,
    kpis: {
      mrr,
      arr: mrr * 12,
      mrrDelta,
      revenue30: series.slice(-30).reduce((sum, row) => sum + row.revenue, 0),
      pipelineValue: openDeals.reduce((sum, d) => sum + Number(d.value), 0),
      weightedPipeline: openDeals.reduce(
        (sum, d) => sum + (Number(d.value) * d.probability) / 100,
        0,
      ),
      openTasks: taskRows.filter((t) => t.status !== "done" && t.status !== "cancelled").length,
      overdueTasks: taskRows.filter(
        (t) => t.due_date && t.due_date < new Date().toISOString().slice(0, 10) && t.status !== "done",
      ).length,
      aiTokens30: series.slice(-30).reduce((sum, row) => sum + row.aiTokens, 0),
      storageMb: Number((metrics.data ?? []).at(-1)?.storage_mb ?? 0),
      activeCustomers: (customers.data ?? []).filter((c) => c.status === "active").length,
      memoryCount: memories.count ?? 0,
      activeUsers: latest?.activeUsers ?? 0,
    },
    pipeline: dealRows,
    tasks: taskRows.slice(0, 8),
    meetings: meetings.data ?? [],
    notifications: notifications.data ?? [],
    activities: activities.data ?? [],
  };
}

export async function loadConversations(supabase: Client, orgId: string) {
  const { data, error } = await supabase
    .from("conversations")
    .select("id, title, agent_key, updated_at")
    .eq("org_id", orgId)
    .order("updated_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function loadMessages(supabase: Client, orgId: string, conversationId: string) {
  const { data, error } = await supabase
    .from("messages")
    .select("id, role, content, cited_memory_ids, created_at")
    .eq("org_id", orgId)
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return data ?? [];
}
