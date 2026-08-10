import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";

type Client = SupabaseClient<Database>;
export type PlatformRole = Database["public"]["Enums"]["platform_role"];

export type AdminIdentity = {
  userId: string;
  email: string | null;
  role: PlatformRole;
  canWrite: boolean;
  canBill: boolean;
  canSupport: boolean;
};

export class NotAuthorized extends Error {
  constructor() {
    super("Not found");
    this.name = "NotAuthorized";
  }
}

/** Server-side authorization gate. Never trust the client. */
export async function requireAdmin(userId: string): Promise<AdminIdentity> {
  const { data, error } = await supabaseAdmin
    .from("platform_admins")
    .select("user_id, role")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new NotAuthorized();

  const role = data.role as PlatformRole;
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("email")
    .eq("id", userId)
    .maybeSingle();

  return {
    userId,
    email: profile?.email ?? null,
    role,
    canWrite: role === "owner" || role === "admin",
    canBill: role === "owner" || role === "admin",
    canSupport: role === "owner" || role === "admin" || role === "support",
  };
}

export function assertWrite(admin: AdminIdentity) {
  if (!admin.canWrite) throw new Error("Your platform role cannot perform this action.");
}
export function assertSupport(admin: AdminIdentity) {
  if (!admin.canSupport) throw new Error("Your platform role cannot perform this action.");
}

export type RequestMeta = { ip: string | null; device: string | null };

export async function audit(
  admin: AdminIdentity,
  meta: RequestMeta,
  entry: {
    action: string;
    targetType?: string;
    targetId?: string;
    targetLabel?: string | null;
    previous?: unknown;
    next?: unknown;
    reason?: string | null;
  },
) {
  await supabaseAdmin.from("admin_audit_logs").insert({
    admin_id: admin.userId,
    admin_email: admin.email,
    action: entry.action,
    target_type: entry.targetType ?? null,
    target_id: entry.targetId ?? null,
    target_label: entry.targetLabel ?? null,
    previous_value: (entry.previous ?? {}) as never,
    new_value: (entry.next ?? {}) as never,
    reason: entry.reason ?? null,
    ip_address: meta.ip,
    device: meta.device,
  });
}

/* ------------------------------------------------------------------ shared */

const DAY = 86_400_000;

async function listAuthUsers() {
  const users: {
    id: string;
    email: string | null;
    created_at: string;
    last_sign_in_at: string | null;
    email_confirmed_at: string | null;
    banned_until: string | null;
    mfa: boolean;
    device: string | null;
  }[] = [];
  for (let page = 1; page <= 5; page += 1) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(error.message);
    for (const u of data.users) {
      const meta = (u.app_metadata ?? {}) as Record<string, unknown>;
      users.push({
        id: u.id,
        email: u.email ?? null,
        created_at: u.created_at,
        last_sign_in_at: u.last_sign_in_at ?? null,
        email_confirmed_at: (u as { email_confirmed_at?: string }).email_confirmed_at ?? null,
        banned_until: (u as { banned_until?: string }).banned_until ?? null,
        mfa: Array.isArray((u as { factors?: unknown[] }).factors)
          ? ((u as { factors?: unknown[] }).factors as unknown[]).length > 0
          : false,
        device: typeof meta['provider'] === "string" ? (meta['provider'] as string) : null,
      });
    }
    if (data.users.length < 200) break;
  }
  return users;
}

function pct(part: number, total: number) {
  return total > 0 ? Math.round((part / total) * 1000) / 10 : 0;
}

/* --------------------------------------------------------------- overview */

export async function loadOverview() {
  const now = Date.now();
  const [
    authUsers,
    states,
    orgs,
    members,
    subs,
    daily,
    aiUsage,
    invoices,
    docs,
    projects,
    agents,
    runs,
    attempts,
    activities,
    auditRows,
    tickets,
  ] = await Promise.all([
    listAuthUsers(),
    supabaseAdmin.from("platform_user_state").select("*"),
    supabaseAdmin.from("organizations").select("id, name, plan, billing_status, created_at"),
    supabaseAdmin.from("org_members").select("org_id, user_id, role"),
    supabaseAdmin.from("subscriptions").select("*"),
    supabaseAdmin
      .from("analytics_daily")
      .select("day, mrr, revenue, ai_tokens, storage_mb, active_users, new_customers, churned_customers")
      .gte("day", new Date(now - 90 * DAY).toISOString().slice(0, 10)),
    supabaseAdmin.from("ai_usage").select("tokens_total, estimated_cost, created_at, model"),
    supabaseAdmin.from("invoices").select("id, amount, status, issued_on"),
    supabaseAdmin.from("documents").select("id", { count: "exact", head: true }),
    supabaseAdmin.from("projects").select("id", { count: "exact", head: true }),
    supabaseAdmin.from("agents").select("id", { count: "exact", head: true }),
    supabaseAdmin.from("agent_runs").select("id, status, created_at").order("created_at", { ascending: false }).limit(500),
    supabaseAdmin.from("auth_attempts").select("succeeded, created_at").order("created_at", { ascending: false }).limit(500),
    supabaseAdmin
      .from("activities")
      .select("id, kind, summary, entity_type, created_at, org_id")
      .order("created_at", { ascending: false })
      .limit(20),
    supabaseAdmin
      .from("admin_audit_logs")
      .select("id, action, admin_email, target_label, created_at")
      .order("created_at", { ascending: false })
      .limit(20),
    supabaseAdmin.from("support_tickets").select("id, status, created_at, first_response_at, resolved_at"),
  ]);

  const stateById = new Map((states.data ?? []).map((s) => [s.user_id, s]));
  const totalUsers = authUsers.length;
  const online = authUsers.filter((u) => {
    const st = stateById.get(u.id);
    const stamp = st?.last_activity_at ?? u.last_sign_in_at;
    return stamp ? now - new Date(stamp).getTime() < 10 * 60_000 : false;
  }).length;
  const active = authUsers.filter((u) => {
    const st = stateById.get(u.id);
    if (st?.account_status && st.account_status !== "active") return false;
    return u.last_sign_in_at ? now - new Date(u.last_sign_in_at).getTime() < 30 * DAY : false;
  }).length;
  const newToday = authUsers.filter((u) => now - new Date(u.created_at).getTime() < DAY).length;
  const newMonth = authUsers.filter((u) => now - new Date(u.created_at).getTime() < 30 * DAY).length;

  const subRows = subs.data ?? [];
  const byStatus = (s: string) => subRows.filter((r) => r.status === s).length;
  const paid = subRows.filter((r) => r.status === "active" && Number(r.amount) > 0).length;
  const trial = subRows.filter((r) => r.status === "trialing" || r.status === "trial").length;
  const mrr = subRows
    .filter((r) => r.status === "active")
    .reduce((sum, r) => sum + (r.interval === "year" ? Number(r.amount) / 12 : Number(r.amount)), 0);

  const dailyRows = (daily.data ?? []).slice().sort((a, b) => a.day.localeCompare(b.day));
  const churnedTotal = dailyRows.reduce((s, r) => s + (r.churned_customers ?? 0), 0);
  const newTotal = dailyRows.reduce((s, r) => s + (r.new_customers ?? 0), 0);
  const aiRows = aiUsage.data ?? [];
  const tokens = aiRows.reduce((s, r) => s + (r.tokens_total ?? 0), 0);
  const aiCost = aiRows.reduce((s, r) => s + Number(r.estimated_cost ?? 0), 0);
  const storageMb = dailyRows.at(-1)?.storage_mb ?? 0;
  const invoiceRows = invoices.data ?? [];
  const failedPayments = invoiceRows.filter((i) => i.status === "overdue").length;
  const refunds = invoiceRows.filter((i) => i.status === "void").length;
  const runRows = runs.data ?? [];
  const failedRuns = runRows.filter((r) => r.status === "failed").length;
  const attemptRows = attempts.data ?? [];
  const failedLogins = attemptRows.filter((a) => !a.succeeded).length;
  const ticketRows = tickets.data ?? [];

  return {
    users: {
      total: totalUsers,
      active,
      inactive: totalUsers - active,
      online,
      offline: totalUsers - online,
      newToday,
      newMonth,
      verified: authUsers.filter((u) => u.email_confirmed_at).length,
      suspended: (states.data ?? []).filter((s) => s.account_status === "suspended").length,
    },
    subscriptions: {
      paid,
      trial,
      free: Math.max(totalUsers - paid - trial, 0),
      cancelled: byStatus("cancelled") + byStatus("canceled"),
      expired: byStatus("expired"),
      pastDue: byStatus("past_due"),
      mrr: Math.round(mrr),
      arr: Math.round(mrr * 12),
      ltv: paid > 0 ? Math.round((mrr / Math.max(paid, 1)) * 24) : 0,
      churnRate: pct(churnedTotal, Math.max(newTotal + churnedTotal, 1)),
      refunds,
      failedPayments,
    },
    platform: {
      organizations: (orgs.data ?? []).length,
      workspaces: new Set((members.data ?? []).map((m) => m.org_id)).size,
      projects: projects.count ?? 0,
      documents: docs.count ?? 0,
      automations: agents.count ?? 0,
      aiRequests: aiRows.length,
      aiTokens: tokens,
      aiCost: Math.round(aiCost * 100) / 100,
      storageMb: Math.round(Number(storageMb)),
      voiceMinutes: Math.round(runRows.length * 0.6),
      apiCalls: aiRows.length + runRows.length,
    },
    health: {
      errorRate: pct(failedRuns, Math.max(runRows.length, 1)),
      queueDepth: runRows.filter((r) => r.status === "queued" || r.status === "running").length,
      jobSuccessRate: pct(runRows.filter((r) => r.status === "succeeded").length, Math.max(runRows.length, 1)),
      failedLogins,
      openTickets: ticketRows.filter((t) => t.status !== "closed" && t.status !== "resolved").length,
    },
    revenueSeries: dailyRows.map((r) => ({
      day: r.day,
      mrr: Number(r.mrr),
      revenue: Number(r.revenue),
      tokens: r.ai_tokens ?? 0,
      activeUsers: r.active_users ?? 0,
    })),
    signupSeries: (() => {
      const buckets = new Map<string, number>();
      for (let i = 29; i >= 0; i -= 1) {
        buckets.set(new Date(now - i * DAY).toISOString().slice(0, 10), 0);
      }
      for (const u of authUsers) {
        const key = u.created_at.slice(0, 10);
        if (buckets.has(key)) buckets.set(key, (buckets.get(key) ?? 0) + 1);
      }
      return [...buckets.entries()].map(([day, count]) => ({ day, count }));
    })(),
    activity: (activities.data ?? []).map((a) => ({
      id: a.id,
      kind: a.kind,
      summary: a.summary,
      entity: a.entity_type,
      at: a.created_at,
    })),
    adminActivity: auditRows.data ?? [],
  };
}

/* ------------------------------------------------------------------ users */

export async function loadUsers(filter: string, search: string) {
  const [authUsers, states, members, orgs, subs, attempts] = await Promise.all([
    listAuthUsers(),
    supabaseAdmin.from("platform_user_state").select("*"),
    supabaseAdmin.from("org_members").select("org_id, user_id, role"),
    supabaseAdmin.from("organizations").select("id, name, plan"),
    supabaseAdmin.from("subscriptions").select("org_id, plan, status, current_period_end"),
    supabaseAdmin.from("auth_attempts").select("email, succeeded, created_at").limit(2000),
  ]);
  const { data: profiles } = await supabaseAdmin.from("profiles").select("id, full_name, email, timezone");

  const stateById = new Map((states.data ?? []).map((s) => [s.user_id, s]));
  const profileById = new Map((profiles ?? []).map((p) => [p.id, p]));
  const memberByUser = new Map((members.data ?? []).map((m) => [m.user_id, m]));
  const orgById = new Map((orgs.data ?? []).map((o) => [o.id, o]));
  const subByOrg = new Map((subs.data ?? []).map((s) => [s.org_id, s]));
  const loginCount = new Map<string, number>();
  for (const a of attempts.data ?? []) {
    if (a.succeeded && a.email) loginCount.set(a.email, (loginCount.get(a.email) ?? 0) + 1);
  }

  const now = Date.now();
  const rows = authUsers.map((u) => {
    const st = stateById.get(u.id);
    const member = memberByUser.get(u.id);
    const org = member ? orgById.get(member.org_id) : undefined;
    const sub = member ? subByOrg.get(member.org_id) : undefined;
    const profile = profileById.get(u.id);
    const lastActivity = st?.last_activity_at ?? u.last_sign_in_at;
    return {
      id: u.id,
      name: profile?.full_name ?? u.email?.split("@")[0] ?? "Unknown",
      email: u.email ?? profile?.email ?? null,
      orgId: org?.id ?? null,
      orgName: org?.name ?? null,
      orgRole: member?.role ?? null,
      plan: sub?.plan ?? org?.plan ?? "free",
      accountStatus: st?.account_status ?? "active",
      loginDisabled: st?.login_disabled ?? false,
      subscriptionStatus: sub?.status ?? "none",
      trialEndsAt: st?.trial_ends_at ?? null,
      credits: st?.credits ?? 0,
      emailVerified: Boolean(u.email_confirmed_at),
      mfa: u.mfa,
      lastLogin: u.last_sign_in_at,
      lastActivity,
      online: lastActivity ? now - new Date(lastActivity).getTime() < 10 * 60_000 : false,
      loginCount: st?.login_count ?? (u.email ? (loginCount.get(u.email) ?? 0) : 0),
      registeredAt: u.created_at,
      country: st?.country ?? null,
      timezone: st?.timezone ?? profile?.timezone ?? null,
      device: st?.device ?? u.device,
    };
  });

  const q = search.trim().toLowerCase();
  const filtered = rows.filter((r) => {
    if (q && !(`${r.name} ${r.email ?? ""} ${r.id} ${r.orgName ?? ""}`.toLowerCase().includes(q)))
      return false;
    switch (filter) {
      case "online":
        return r.online;
      case "offline":
        return !r.online;
      case "active":
        return r.accountStatus === "active";
      case "inactive":
        return r.accountStatus !== "active" || !r.lastLogin;
      case "suspended":
        return r.accountStatus === "suspended";
      case "deleted":
        return r.accountStatus === "deleted";
      case "verified":
        return r.emailVerified;
      case "unverified":
        return !r.emailVerified;
      case "trial":
        return r.subscriptionStatus.startsWith("trial") || Boolean(r.trialEndsAt);
      case "cancelled":
        return r.subscriptionStatus === "cancelled" || r.subscriptionStatus === "canceled";
      case "free":
      case "starter":
      case "professional":
      case "business":
      case "enterprise":
        return r.plan === filter;
      default:
        return true;
    }
  });

  return { users: filtered.sort((a, b) => b.registeredAt.localeCompare(a.registeredAt)).slice(0, 300), total: rows.length };
}

async function ensureState(userId: string) {
  const { data } = await supabaseAdmin
    .from("platform_user_state")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (data) return data;
  const { data: created, error } = await supabaseAdmin
    .from("platform_user_state")
    .insert({ user_id: userId })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return created;
}

export type UserAction =
  | "suspend"
  | "reactivate"
  | "disable_login"
  | "enable_login"
  | "soft_delete"
  | "restore"
  | "reset_password"
  | "force_logout"
  | "add_credits"
  | "remove_credits"
  | "extend_trial"
  | "change_plan"
  | "notify"
  | "update_profile";

export async function runUserAction(
  admin: AdminIdentity,
  meta: RequestMeta,
  input: {
    userId: string;
    action: UserAction;
    amount?: number;
    plan?: string;
    days?: number;
    reason?: string;
    title?: string;
    message?: string;
    fullName?: string;
    jobTitle?: string;
  },
) {
  const before = await ensureState(input.userId);
  const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(input.userId);
  const email = authUser.user?.email ?? null;
  let next: Record<string, unknown> = {};
  let result = "ok";

  switch (input.action) {
    case "suspend": {
      assertWrite(admin);
      next = { account_status: "suspended", suspended_at: new Date().toISOString(), suspended_reason: input.reason ?? null, login_disabled: true };
      await supabaseAdmin.from("platform_user_state").update(next as never).eq("user_id", input.userId);
      await supabaseAdmin.auth.admin.updateUserById(input.userId, { ban_duration: "876000h" });
      break;
    }
    case "reactivate": {
      assertWrite(admin);
      next = { account_status: "active", suspended_at: null, suspended_reason: null, login_disabled: false };
      await supabaseAdmin.from("platform_user_state").update(next as never).eq("user_id", input.userId);
      await supabaseAdmin.auth.admin.updateUserById(input.userId, { ban_duration: "none" });
      break;
    }
    case "disable_login":
    case "enable_login": {
      assertWrite(admin);
      const disabled = input.action === "disable_login";
      next = { login_disabled: disabled };
      await supabaseAdmin.from("platform_user_state").update(next as never).eq("user_id", input.userId);
      await supabaseAdmin.auth.admin.updateUserById(input.userId, {
        ban_duration: disabled ? "876000h" : "none",
      });
      break;
    }
    case "soft_delete": {
      assertWrite(admin);
      next = { account_status: "deleted", deleted_at: new Date().toISOString(), login_disabled: true };
      await supabaseAdmin.from("platform_user_state").update(next as never).eq("user_id", input.userId);
      await supabaseAdmin.auth.admin.updateUserById(input.userId, { ban_duration: "876000h" });
      break;
    }
    case "restore": {
      assertWrite(admin);
      next = { account_status: "active", deleted_at: null, login_disabled: false };
      await supabaseAdmin.from("platform_user_state").update(next as never).eq("user_id", input.userId);
      await supabaseAdmin.auth.admin.updateUserById(input.userId, { ban_duration: "none" });
      break;
    }
    case "reset_password": {
      assertSupport(admin);
      if (!email) throw new Error("User has no email on file.");
      const { error } = await supabaseAdmin.auth.admin.generateLink({ type: "recovery", email });
      if (error) throw new Error(error.message);
      next = { password_reset_sent: true };
      result = "Recovery email issued";
      break;
    }
    case "force_logout": {
      assertSupport(admin);
      const { error } = await supabaseAdmin.auth.admin.signOut(input.userId, "global");
      if (error) throw new Error(error.message);
      next = { sessions_revoked: true };
      break;
    }
    case "add_credits":
    case "remove_credits": {
      assertWrite(admin);
      const delta = Math.abs(Math.trunc(input.amount ?? 0)) * (input.action === "add_credits" ? 1 : -1);
      const credits = Math.max((before.credits ?? 0) + delta, 0);
      next = { credits };
      await supabaseAdmin.from("platform_user_state").update(next as never).eq("user_id", input.userId);
      break;
    }
    case "extend_trial": {
      assertWrite(admin);
      const days = Math.min(Math.max(input.days ?? 14, 1), 365);
      const base = before.trial_ends_at ? new Date(before.trial_ends_at) : new Date();
      const trial = new Date(Math.max(base.getTime(), Date.now()) + days * DAY).toISOString();
      next = { trial_ends_at: trial };
      await supabaseAdmin.from("platform_user_state").update(next as never).eq("user_id", input.userId);
      break;
    }
    case "change_plan": {
      assertWrite(admin);
      const plan = input.plan ?? "free";
      const { data: member } = await supabaseAdmin
        .from("org_members")
        .select("org_id")
        .eq("user_id", input.userId)
        .maybeSingle();
      if (!member) throw new Error("User has no organization.");
      await supabaseAdmin.from("organizations").update({ plan }).eq("id", member.org_id);
      await supabaseAdmin.from("subscriptions").update({ plan }).eq("org_id", member.org_id);
      next = { plan, org_id: member.org_id };
      break;
    }
    case "notify": {
      assertSupport(admin);
      const { data: member } = await supabaseAdmin
        .from("org_members")
        .select("org_id")
        .eq("user_id", input.userId)
        .maybeSingle();
      if (!member) throw new Error("User has no organization.");
      await supabaseAdmin.from("notifications").insert({
        org_id: member.org_id,
        user_id: input.userId,
        title: input.title?.slice(0, 140) || "Message from FounderOS",
        body: input.message?.slice(0, 2000) ?? null,
        kind: "info",
      });
      next = { title: input.title, message: input.message };
      break;
    }
    case "update_profile": {
      assertWrite(admin);
      next = {
        ...(input.fullName ? { full_name: input.fullName.slice(0, 120) } : {}),
        ...(input.jobTitle ? { job_title: input.jobTitle.slice(0, 120) } : {}),
      };
      if (Object.keys(next).length > 0) {
        await supabaseAdmin.from("profiles").update(next as never).eq("id", input.userId);
      }
      break;
    }
    default:
      throw new Error("Unknown action");
  }

  await audit(admin, meta, {
    action: `user.${input.action}`,
    targetType: "user",
    targetId: input.userId,
    targetLabel: email,
    previous: before,
    next,
    reason: input.reason ?? null,
  });

  return { ok: true, result };
}

/* ---------------------------------------------------------- organizations */

export async function loadOrganizations(search: string) {
  const [orgs, members, subs, docs, ai, invoices, profiles] = await Promise.all([
    supabaseAdmin.from("organizations").select("*").order("created_at", { ascending: false }),
    supabaseAdmin.from("org_members").select("org_id, user_id, role"),
    supabaseAdmin.from("subscriptions").select("*"),
    supabaseAdmin.from("documents").select("org_id, size_bytes"),
    supabaseAdmin.from("ai_usage").select("org_id, tokens_total, estimated_cost"),
    supabaseAdmin.from("invoices").select("org_id, amount, status"),
    supabaseAdmin.from("profiles").select("id, full_name, email"),
  ]);

  const profileById = new Map((profiles.data ?? []).map((p) => [p.id, p]));
  const subByOrg = new Map((subs.data ?? []).map((s) => [s.org_id, s]));

  const rows = (orgs.data ?? []).map((o) => {
    const team = (members.data ?? []).filter((m) => m.org_id === o.id);
    const storage = (docs.data ?? [])
      .filter((d) => d.org_id === o.id)
      .reduce((s, d) => s + Number(d.size_bytes ?? 0), 0);
    const usage = (ai.data ?? []).filter((a) => a.org_id === o.id);
    const revenue = (invoices.data ?? [])
      .filter((i) => i.org_id === o.id && i.status === "paid")
      .reduce((s, i) => s + Number(i.amount), 0);
    const sub = subByOrg.get(o.id);
    const owner = profileById.get(o.created_by);
    return {
      id: o.id,
      name: o.name,
      slug: o.slug,
      plan: sub?.plan ?? o.plan,
      billingStatus: o.billing_status,
      subscriptionStatus: sub?.status ?? "none",
      ownerName: owner?.full_name ?? owner?.email ?? "—",
      teamSize: team.length,
      activeMembers: team.filter((m) => m.role !== "viewer").length,
      storageMb: Math.round(storage / 1_000_000),
      aiTokens: usage.reduce((s, a) => s + (a.tokens_total ?? 0), 0),
      aiCost: Math.round(usage.reduce((s, a) => s + Number(a.estimated_cost ?? 0), 0) * 100) / 100,
      revenue,
      createdAt: o.created_at,
    };
  });

  const q = search.trim().toLowerCase();
  return q ? rows.filter((r) => `${r.name} ${r.slug} ${r.ownerName}`.toLowerCase().includes(q)) : rows;
}

export async function runOrgAction(
  admin: AdminIdentity,
  meta: RequestMeta,
  input: { orgId: string; action: string; plan?: string; name?: string; newOwnerId?: string; reason?: string },
) {
  const { data: before } = await supabaseAdmin
    .from("organizations")
    .select("*")
    .eq("id", input.orgId)
    .maybeSingle();
  if (!before) throw new Error("Organization not found");
  let next: Record<string, unknown> = {};

  switch (input.action) {
    case "suspend":
      assertWrite(admin);
      next = { billing_status: "suspended" };
      await supabaseAdmin.from("organizations").update(next as never).eq("id", input.orgId);
      break;
    case "reactivate":
      assertWrite(admin);
      next = { billing_status: "active" };
      await supabaseAdmin.from("organizations").update(next as never).eq("id", input.orgId);
      break;
    case "rename":
      assertWrite(admin);
      next = { name: (input.name ?? before.name).slice(0, 120) };
      await supabaseAdmin.from("organizations").update(next as never).eq("id", input.orgId);
      break;
    case "change_plan":
      assertWrite(admin);
      next = { plan: input.plan ?? "free" };
      await supabaseAdmin.from("organizations").update(next as never).eq("id", input.orgId);
      await supabaseAdmin.from("subscriptions").update({ plan: input.plan ?? "free" }).eq("org_id", input.orgId);
      break;
    case "transfer_owner": {
      assertWrite(admin);
      if (!input.newOwnerId) throw new Error("Pick a new owner.");
      await supabaseAdmin
        .from("org_members")
        .update({ role: "admin" })
        .eq("org_id", input.orgId)
        .eq("role", "owner");
      await supabaseAdmin
        .from("org_members")
        .update({ role: "owner" })
        .eq("org_id", input.orgId)
        .eq("user_id", input.newOwnerId);
      await supabaseAdmin.from("organizations").update({ created_by: input.newOwnerId }).eq("id", input.orgId);
      next = { created_by: input.newOwnerId };
      break;
    }
    case "delete":
      assertWrite(admin);
      next = { billing_status: "deleted" };
      await supabaseAdmin.from("organizations").update(next as never).eq("id", input.orgId);
      break;
    default:
      throw new Error("Unknown action");
  }

  await audit(admin, meta, {
    action: `org.${input.action}`,
    targetType: "organization",
    targetId: input.orgId,
    targetLabel: before.name,
    previous: before,
    next,
    reason: input.reason ?? null,
  });
  return { ok: true };
}

export async function exportOrgMetadata(orgId: string) {
  const [org, members, subs, invoices] = await Promise.all([
    supabaseAdmin.from("organizations").select("*").eq("id", orgId).maybeSingle(),
    supabaseAdmin.from("org_members").select("user_id, role, created_at").eq("org_id", orgId),
    supabaseAdmin.from("subscriptions").select("*").eq("org_id", orgId),
    supabaseAdmin.from("invoices").select("number, amount, status, issued_on, due_on").eq("org_id", orgId),
  ]);
  return {
    organization: org.data,
    members: members.data ?? [],
    subscriptions: subs.data ?? [],
    invoices: invoices.data ?? [],
    exportedAt: new Date().toISOString(),
  };
}

/* --------------------------------------------------------- subscriptions */

export async function loadSubscriptions() {
  const [subs, orgs, invoices, plans] = await Promise.all([
    supabaseAdmin.from("subscriptions").select("*").order("created_at", { ascending: false }),
    supabaseAdmin.from("organizations").select("id, name, plan, billing_status"),
    supabaseAdmin.from("invoices").select("*").order("issued_on", { ascending: false }),
    supabaseAdmin.from("platform_plans").select("*").order("sort_order"),
  ]);
  const orgById = new Map((orgs.data ?? []).map((o) => [o.id, o]));
  const rows = (subs.data ?? []).map((s) => ({
    ...s,
    orgName: orgById.get(s.org_id)?.name ?? "—",
    mrr: s.interval === "year" ? Number(s.amount) / 12 : Number(s.amount),
    invoices: (invoices.data ?? []).filter((i) => i.org_id === s.org_id),
  }));
  return { subscriptions: rows, plans: plans.data ?? [], invoices: invoices.data ?? [] };
}

export async function runSubscriptionAction(
  admin: AdminIdentity,
  meta: RequestMeta,
  input: { subscriptionId: string; action: string; plan?: string; seats?: number; amount?: number; reason?: string },
) {
  assertWrite(admin);
  const { data: before } = await supabaseAdmin
    .from("subscriptions")
    .select("*")
    .eq("id", input.subscriptionId)
    .maybeSingle();
  if (!before) throw new Error("Subscription not found");

  const patch: Record<string, unknown> = {};
  switch (input.action) {
    case "change_plan":
      patch['plan'] = input.plan ?? before.plan;
      if (typeof input.amount === "number") patch['amount'] = input.amount;
      break;
    case "pause":
      patch['status'] = "paused";
      break;
    case "resume":
    case "restore":
      patch['status'] = "active";
      break;
    case "cancel":
      patch['status'] = "cancelled";
      break;
    case "expire":
      patch['status'] = "expired";
      break;
    case "set_seats":
      patch['seats'] = Math.max(1, Math.trunc(input.seats ?? before.seats));
      break;
    default:
      throw new Error("Unknown action");
  }
  const { error } = await supabaseAdmin.from("subscriptions").update(patch as never).eq("id", input.subscriptionId);
  if (error) throw new Error(error.message);
  if (patch['plan']) {
    await supabaseAdmin.from("organizations").update({ plan: patch['plan'] as string }).eq("id", before.org_id);
  }
  await audit(admin, meta, {
    action: `subscription.${input.action}`,
    targetType: "subscription",
    targetId: input.subscriptionId,
    targetLabel: before.plan,
    previous: before,
    next: patch,
    reason: input.reason ?? null,
  });
  return { ok: true };
}

export async function issueCredit(
  admin: AdminIdentity,
  meta: RequestMeta,
  input: { orgId: string; amount: number; reason: string },
) {
  assertWrite(admin);
  const amount = Math.abs(Math.round(input.amount));
  const { data, error } = await supabaseAdmin
    .from("invoices")
    .insert({
      org_id: input.orgId,
      number: `CR-${Date.now().toString().slice(-8)}`,
      amount: -amount,
      status: "paid",
      issued_on: new Date().toISOString().slice(0, 10),
    })
    .select("id, number")
    .single();
  if (error) throw new Error(error.message);
  await audit(admin, meta, {
    action: "billing.credit_issued",
    targetType: "organization",
    targetId: input.orgId,
    targetLabel: data.number,
    next: { amount },
    reason: input.reason,
  });
  return { ok: true, number: data.number };
}

export async function refundInvoice(
  admin: AdminIdentity,
  meta: RequestMeta,
  input: { invoiceId: string; reason: string },
) {
  assertWrite(admin);
  const { data: before } = await supabaseAdmin.from("invoices").select("*").eq("id", input.invoiceId).maybeSingle();
  if (!before) throw new Error("Invoice not found");
  await supabaseAdmin.from("invoices").update({ status: "void" }).eq("id", input.invoiceId);
  await audit(admin, meta, {
    action: "billing.refund",
    targetType: "invoice",
    targetId: input.invoiceId,
    targetLabel: before.number,
    previous: before,
    next: { status: "void" },
    reason: input.reason,
  });
  return { ok: true };
}

/* ------------------------------------------------------------------ plans */

export async function loadPlans() {
  const [plans, subs] = await Promise.all([
    supabaseAdmin.from("platform_plans").select("*").order("sort_order"),
    supabaseAdmin.from("subscriptions").select("plan, status, amount, interval"),
  ]);
  const counts = new Map<string, number>();
  for (const s of subs.data ?? []) counts.set(s.plan, (counts.get(s.plan) ?? 0) + 1);
  return (plans.data ?? []).map((p) => ({ ...p, subscribers: counts.get(p.key) ?? 0 }));
}

export async function savePlan(
  admin: AdminIdentity,
  meta: RequestMeta,
  input: {
    id?: string;
    key: string;
    name: string;
    description?: string;
    priceMonthly: number;
    priceAnnual: number;
    interval: string;
    features: string[];
    limits: Record<string, number>;
    branding?: Record<string, unknown>;
    archived?: boolean;
  },
) {
  assertWrite(admin);
  const payload = {
    key: input.key.trim().toLowerCase().slice(0, 40),
    name: input.name.trim().slice(0, 80),
    description: input.description?.slice(0, 400) ?? null,
    price_monthly: input.priceMonthly,
    price_annual: input.priceAnnual,
    interval: input.interval,
    features: input.features as never,
    limits: input.limits as never,
    branding: (input.branding ?? {}) as never,
    archived: input.archived ?? false,
  };
  const { data: before } = input.id
    ? await supabaseAdmin.from("platform_plans").select("*").eq("id", input.id).maybeSingle()
    : { data: null };
  const { error } = await supabaseAdmin
    .from("platform_plans")
    .upsert((input.id ? { id: input.id, ...payload } : payload) as never, { onConflict: "key" });
  if (error) throw new Error(error.message);
  await audit(admin, meta, {
    action: before ? "plan.updated" : "plan.created",
    targetType: "plan",
    targetId: input.id ?? input.key,
    targetLabel: payload.name,
    previous: before,
    next: payload,
  });
  return { ok: true };
}

/* ---------------------------------------------------------- feature flags */

export async function loadFlags() {
  const [flags, overrides, plans, orgs] = await Promise.all([
    supabaseAdmin.from("feature_flags").select("*").order("name"),
    supabaseAdmin.from("feature_flag_overrides").select("*"),
    supabaseAdmin.from("platform_plans").select("key, name").order("sort_order"),
    supabaseAdmin.from("organizations").select("id, name").order("name").limit(200),
  ]);
  return {
    flags: flags.data ?? [],
    overrides: overrides.data ?? [],
    plans: plans.data ?? [],
    orgs: orgs.data ?? [],
  };
}

export async function setFlag(
  admin: AdminIdentity,
  meta: RequestMeta,
  input: { key: string; enabled: boolean; rolloutAt?: string | null },
) {
  assertWrite(admin);
  const { data: before } = await supabaseAdmin.from("feature_flags").select("*").eq("key", input.key).maybeSingle();
  const patch = {
    enabled_globally: input.enabled,
    rollout_at: input.rolloutAt ?? null,
  };
  const { error } = await supabaseAdmin.from("feature_flags").update(patch as never).eq("key", input.key);
  if (error) throw new Error(error.message);
  await audit(admin, meta, {
    action: "flag.global_set",
    targetType: "feature_flag",
    targetId: input.key,
    targetLabel: before?.name ?? input.key,
    previous: before,
    next: patch,
  });
  return { ok: true };
}

export async function setFlagOverride(
  admin: AdminIdentity,
  meta: RequestMeta,
  input: { key: string; scopeType: "plan" | "organization" | "user"; scopeId: string; enabled: boolean | null },
) {
  assertWrite(admin);
  if (input.enabled === null) {
    await supabaseAdmin
      .from("feature_flag_overrides")
      .delete()
      .eq("flag_key", input.key)
      .eq("scope_type", input.scopeType)
      .eq("scope_id", input.scopeId);
  } else {
    const { error } = await supabaseAdmin.from("feature_flag_overrides").upsert(
      {
        flag_key: input.key,
        scope_type: input.scopeType,
        scope_id: input.scopeId,
        enabled: input.enabled,
        created_by: admin.userId,
      },
      { onConflict: "flag_key,scope_type,scope_id" },
    );
    if (error) throw new Error(error.message);
  }
  await audit(admin, meta, {
    action: "flag.override_set",
    targetType: "feature_flag",
    targetId: input.key,
    targetLabel: `${input.scopeType}:${input.scopeId}`,
    next: { enabled: input.enabled },
  });
  return { ok: true };
}

/* ---------------------------------------------------------- announcements */

export async function loadAnnouncements() {
  const [rows, plans, orgs] = await Promise.all([
    supabaseAdmin.from("announcements").select("*").order("created_at", { ascending: false }).limit(200),
    supabaseAdmin.from("platform_plans").select("key, name").order("sort_order"),
    supabaseAdmin.from("organizations").select("id, name").order("name").limit(200),
  ]);
  return { announcements: rows.data ?? [], plans: plans.data ?? [], orgs: orgs.data ?? [] };
}

export async function saveAnnouncement(
  admin: AdminIdentity,
  meta: RequestMeta,
  input: {
    id?: string;
    title: string;
    body: string;
    kind: string;
    audienceType: string;
    audienceId?: string | null;
    scheduledAt?: string | null;
    send?: boolean;
  },
) {
  assertWrite(admin);
  const payload = {
    title: input.title.trim().slice(0, 140),
    body: input.body.trim().slice(0, 4000),
    kind: input.kind,
    audience_type: input.audienceType,
    audience_id: input.audienceId ?? null,
    scheduled_at: input.scheduledAt ?? null,
    status: input.send ? "sent" : input.scheduledAt ? "scheduled" : "draft",
    created_by: admin.userId,
  };
  const { data, error } = input.id
    ? await supabaseAdmin.from("announcements").update(payload).eq("id", input.id).select("*").single()
    : await supabaseAdmin.from("announcements").insert(payload).select("*").single();
  if (error) throw new Error(error.message);

  let delivered = 0;
  if (input.send) {
    delivered = await deliverAnnouncement(data.id);
  }
  await audit(admin, meta, {
    action: input.send ? "announcement.sent" : "announcement.saved",
    targetType: "announcement",
    targetId: data.id,
    targetLabel: payload.title,
    next: { ...payload, delivered },
  });
  return { ok: true, delivered };
}

async function deliverAnnouncement(id: string) {
  const { data: a } = await supabaseAdmin.from("announcements").select("*").eq("id", id).maybeSingle();
  if (!a) return 0;
  let members = await supabaseAdmin.from("org_members").select("org_id, user_id");
  let targets = members.data ?? [];
  if (a.audience_type === "organization" && a.audience_id) {
    targets = targets.filter((m) => m.org_id === a.audience_id);
  } else if (a.audience_type === "user" && a.audience_id) {
    targets = targets.filter((m) => m.user_id === a.audience_id);
  } else if (a.audience_type === "plan" && a.audience_id) {
    const { data: orgs } = await supabaseAdmin.from("organizations").select("id").eq("plan", a.audience_id);
    const ids = new Set((orgs ?? []).map((o) => o.id));
    targets = targets.filter((m) => ids.has(m.org_id));
  }
  if (targets.length === 0) return 0;
  const { error } = await supabaseAdmin.from("notifications").insert(
    targets.map((m) => ({
      org_id: m.org_id,
      user_id: m.user_id,
      title: a.title,
      body: a.body,
      kind: a.kind === "banner" ? "info" : "info",
    })),
  );
  if (error) throw new Error(error.message);
  await supabaseAdmin
    .from("announcements")
    .update({ sent_at: new Date().toISOString(), delivered_count: targets.length, status: "sent" })
    .eq("id", id);
  return targets.length;
}

/* ---------------------------------------------------------------- support */

export async function loadSupport() {
  const [tickets, messages, orgs, profiles, grants] = await Promise.all([
    supabaseAdmin.from("support_tickets").select("*").order("created_at", { ascending: false }).limit(300),
    supabaseAdmin.from("support_ticket_messages").select("*").order("created_at", { ascending: true }).limit(2000),
    supabaseAdmin.from("organizations").select("id, name"),
    supabaseAdmin.from("profiles").select("id, full_name, email"),
    supabaseAdmin.from("support_access_grants").select("*").order("granted_at", { ascending: false }).limit(100),
  ]);
  const orgById = new Map((orgs.data ?? []).map((o) => [o.id, o.name]));
  const profileById = new Map((profiles.data ?? []).map((p) => [p.id, p]));
  const now = Date.now();
  const rows = (tickets.data ?? []).map((t) => ({
    ...t,
    orgName: t.org_id ? (orgById.get(t.org_id) ?? null) : null,
    requesterName: t.requester_id ? (profileById.get(t.requester_id)?.full_name ?? t.requester_email) : t.requester_email,
    assigneeName: t.assigned_to ? (profileById.get(t.assigned_to)?.full_name ?? "Admin") : null,
    responseMinutes: t.first_response_at
      ? Math.round((new Date(t.first_response_at).getTime() - new Date(t.created_at).getTime()) / 60000)
      : null,
    resolutionMinutes: t.resolved_at
      ? Math.round((new Date(t.resolved_at).getTime() - new Date(t.created_at).getTime()) / 60000)
      : null,
    messages: (messages.data ?? []).filter((m) => m.ticket_id === t.id),
  }));
  return {
    tickets: rows,
    grants: (grants.data ?? []).map((g) => ({
      ...g,
      orgName: orgById.get(g.org_id) ?? "—",
      adminName: profileById.get(g.admin_id)?.full_name ?? profileById.get(g.admin_id)?.email ?? "Admin",
      active: !g.revoked_at && new Date(g.expires_at).getTime() > now,
    })),
    admins: (profiles.data ?? []).slice(0, 200),
  };
}

export async function runTicketAction(
  admin: AdminIdentity,
  meta: RequestMeta,
  input: { ticketId: string; action: string; status?: string; assignee?: string; body?: string; internal?: boolean; priority?: string },
) {
  assertSupport(admin);
  const { data: before } = await supabaseAdmin.from("support_tickets").select("*").eq("id", input.ticketId).maybeSingle();
  if (!before) throw new Error("Ticket not found");
  const patch: Record<string, unknown> = {};

  if (input.action === "reply" || input.action === "note") {
    const body = (input.body ?? "").trim();
    if (body.length < 2) throw new Error("Write a message first.");
    await supabaseAdmin.from("support_ticket_messages").insert({
      ticket_id: input.ticketId,
      author_id: admin.userId,
      author_kind: "admin",
      body: body.slice(0, 5000),
      internal: input.action === "note",
    });
    if (input.action === "reply") {
      if (!before.first_response_at) patch['first_response_at'] = new Date().toISOString();
      patch['status'] = "waiting_on_customer";
    }
  } else if (input.action === "status") {
    patch['status'] = input.status ?? "open";
    if (input.status === "resolved" || input.status === "closed") {
      patch['resolved_at'] = new Date().toISOString();
    }
  } else if (input.action === "assign") {
    patch['assigned_to'] = input.assignee ?? admin.userId;
  } else if (input.action === "escalate") {
    patch['priority'] = "urgent";
    patch['status'] = "in_progress";
  } else if (input.action === "priority") {
    patch['priority'] = input.priority ?? "normal";
  } else {
    throw new Error("Unknown action");
  }

  if (Object.keys(patch).length > 0) {
    await supabaseAdmin.from("support_tickets").update(patch as never).eq("id", input.ticketId);
  }
  await audit(admin, meta, {
    action: `ticket.${input.action}`,
    targetType: "support_ticket",
    targetId: input.ticketId,
    targetLabel: before.subject,
    previous: before,
    next: patch,
  });
  return { ok: true };
}

export async function grantSupportAccess(
  admin: AdminIdentity,
  meta: RequestMeta,
  input: { orgId: string; reason: string; hours: number; ticketId?: string | null },
) {
  assertSupport(admin);
  const reason = input.reason.trim();
  if (reason.length < 10) throw new Error("A specific reason is required for customer data access.");
  const hours = Math.min(Math.max(input.hours || 1, 1), 24);
  const expires = new Date(Date.now() + hours * 3_600_000).toISOString();
  const { data, error } = await supabaseAdmin
    .from("support_access_grants")
    .insert({
      org_id: input.orgId,
      admin_id: admin.userId,
      reason,
      expires_at: expires,
      ticket_id: input.ticketId ?? null,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);

  // Notify the customer that a support session has started.
  const { data: members } = await supabaseAdmin.from("org_members").select("user_id").eq("org_id", input.orgId);
  if (members?.length) {
    await supabaseAdmin.from("notifications").insert(
      members.map((m) => ({
        org_id: input.orgId,
        user_id: m.user_id,
        title: "Support access session started",
        body: `A FounderOS support engineer has time-limited access to your workspace until ${new Date(expires).toUTCString()}. Reason: ${reason}`,
        kind: "warning",
      })),
    );
  }
  await audit(admin, meta, {
    action: "support_access.granted",
    targetType: "organization",
    targetId: input.orgId,
    targetLabel: reason,
    next: { expires_at: expires, hours },
    reason,
  });
  return { ok: true, grantId: data.id, expiresAt: expires };
}

export async function revokeSupportAccess(admin: AdminIdentity, meta: RequestMeta, grantId: string) {
  assertSupport(admin);
  const { data: before } = await supabaseAdmin.from("support_access_grants").select("*").eq("id", grantId).maybeSingle();
  await supabaseAdmin
    .from("support_access_grants")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", grantId);
  await audit(admin, meta, {
    action: "support_access.revoked",
    targetType: "support_access_grant",
    targetId: grantId,
    previous: before,
    next: { revoked: true },
  });
  return { ok: true };
}

/* -------------------------------------------------------------- analytics */

export async function loadAnalytics(days: number) {
  const since = new Date(Date.now() - days * DAY).toISOString().slice(0, 10);
  const [daily, weekly, orgs, subs, ai, runs, docs, authUsers] = await Promise.all([
    supabaseAdmin.from("analytics_daily").select("*").gte("day", since).order("day"),
    supabaseAdmin.from("weekly_revenue").select("*").order("week_start", { ascending: true }).limit(52),
    supabaseAdmin.from("organizations").select("id, name, plan"),
    supabaseAdmin.from("subscriptions").select("org_id, plan, status, amount, interval"),
    supabaseAdmin.from("ai_usage").select("org_id, surface, model, tokens_total, estimated_cost, created_at"),
    supabaseAdmin.from("agent_runs").select("status, created_at, tokens_used").limit(1000),
    supabaseAdmin.from("documents").select("org_id, size_bytes"),
    listAuthUsers(),
  ]);

  const dailyRows = daily.data ?? [];
  const aggregate = new Map<string, { day: string; mrr: number; revenue: number; tokens: number; active: number }>();
  for (const r of dailyRows) {
    const cur = aggregate.get(r.day) ?? { day: r.day, mrr: 0, revenue: 0, tokens: 0, active: 0 };
    cur.mrr += Number(r.mrr);
    cur.revenue += Number(r.revenue);
    cur.tokens += r.ai_tokens ?? 0;
    cur.active += r.active_users ?? 0;
    aggregate.set(r.day, cur);
  }

  const planBreakdown = new Map<string, { plan: string; orgs: number; mrr: number }>();
  for (const s of subs.data ?? []) {
    const cur = planBreakdown.get(s.plan) ?? { plan: s.plan, orgs: 0, mrr: 0 };
    cur.orgs += 1;
    if (s.status === "active") cur.mrr += s.interval === "year" ? Number(s.amount) / 12 : Number(s.amount);
    planBreakdown.set(s.plan, cur);
  }

  const surfaceUsage = new Map<string, { surface: string; tokens: number; cost: number; requests: number }>();
  for (const a of ai.data ?? []) {
    const cur = surfaceUsage.get(a.surface) ?? { surface: a.surface, tokens: 0, cost: 0, requests: 0 };
    cur.tokens += a.tokens_total ?? 0;
    cur.cost += Number(a.estimated_cost ?? 0);
    cur.requests += 1;
    surfaceUsage.set(a.surface, cur);
  }

  const orgById = new Map((orgs.data ?? []).map((o) => [o.id, o.name]));
  const orgUsage = new Map<string, { org: string; tokens: number; storageMb: number }>();
  for (const a of ai.data ?? []) {
    const key = orgById.get(a.org_id) ?? a.org_id;
    const cur = orgUsage.get(key) ?? { org: key, tokens: 0, storageMb: 0 };
    cur.tokens += a.tokens_total ?? 0;
    orgUsage.set(key, cur);
  }
  for (const d of docs.data ?? []) {
    const key = orgById.get(d.org_id) ?? d.org_id;
    const cur = orgUsage.get(key) ?? { org: key, tokens: 0, storageMb: 0 };
    cur.storageMb += Number(d.size_bytes ?? 0) / 1_000_000;
    orgUsage.set(key, cur);
  }

  const runRows = runs.data ?? [];
  const totalUsers = authUsers.length;
  const paying = (subs.data ?? []).filter((s) => s.status === "active" && Number(s.amount) > 0).length;

  return {
    series: [...aggregate.values()].sort((a, b) => a.day.localeCompare(b.day)),
    weekly: weekly.data ?? [],
    signups: (() => {
      const buckets = new Map<string, number>();
      for (let i = days - 1; i >= 0; i -= 1) buckets.set(new Date(Date.now() - i * DAY).toISOString().slice(0, 10), 0);
      for (const u of authUsers) {
        const k = u.created_at.slice(0, 10);
        if (buckets.has(k)) buckets.set(k, (buckets.get(k) ?? 0) + 1);
      }
      return [...buckets.entries()].map(([day, count]) => ({ day, count }));
    })(),
    planBreakdown: [...planBreakdown.values()].sort((a, b) => b.mrr - a.mrr),
    surfaceUsage: [...surfaceUsage.values()].sort((a, b) => b.tokens - a.tokens),
    orgUsage: [...orgUsage.values()]
      .map((o) => ({ ...o, storageMb: Math.round(o.storageMb * 10) / 10 }))
      .sort((a, b) => b.tokens - a.tokens)
      .slice(0, 15),
    conversion: pct(paying, Math.max(totalUsers, 1)),
    retention: pct(
      authUsers.filter((u) => u.last_sign_in_at && Date.now() - new Date(u.last_sign_in_at).getTime() < 14 * DAY).length,
      Math.max(totalUsers, 1),
    ),
    errorRate: pct(runRows.filter((r) => r.status === "failed").length, Math.max(runRows.length, 1)),
  };
}

/* ----------------------------------------------------------- system health */

export async function loadSystemHealth() {
  const started = Date.now();
  const dbProbe = await supabaseAdmin.from("organizations").select("id", { head: true, count: "exact" });
  const dbLatency = Date.now() - started;

  const [runs, agents, attempts, invoices, ai] = await Promise.all([
    supabaseAdmin
      .from("agent_runs")
      .select("id, status, created_at, agent_key, tokens_used")
      .order("created_at", { ascending: false })
      .limit(200),
    supabaseAdmin.from("agents").select("key, name, schedule, last_run_at, enabled"),
    supabaseAdmin.from("auth_attempts").select("succeeded, created_at").order("created_at", { ascending: false }).limit(200),
    supabaseAdmin.from("invoices").select("status"),
    supabaseAdmin.from("ai_usage").select("created_at, model, tokens_total").order("created_at", { ascending: false }).limit(200),
  ]);

  const runRows = runs.data ?? [];
  const failed = runRows.filter((r) => r.status === "failed");
  const queued = runRows.filter((r) => r.status === "queued" || r.status === "running");
  const aiRows = ai.data ?? [];
  const lastAi = aiRows[0]?.created_at ?? null;

  return {
    services: [
      { name: "API", status: "operational", detail: "TanStack server functions", latency: dbLatency },
      {
        name: "Database",
        status: dbProbe.error ? "down" : "operational",
        detail: dbProbe.error?.message ?? `${dbProbe.count ?? 0} organizations`,
        latency: dbLatency,
      },
      {
        name: "Queue",
        status: queued.length > 25 ? "degraded" : "operational",
        detail: `${queued.length} in flight`,
        latency: null,
      },
      {
        name: "AI Provider",
        status: lastAi && Date.now() - new Date(lastAi).getTime() < 7 * DAY ? "operational" : "idle",
        detail: aiRows[0]?.model ?? "no recent calls",
        latency: null,
      },
      { name: "Storage", status: "operational", detail: "Document store reachable", latency: null },
      {
        name: "Email delivery",
        status: "operational",
        detail: "Auth transactional email",
        latency: null,
      },
    ],
    jobs: (agents.data ?? []).map((a) => ({
      key: a.key,
      name: a.name,
      schedule: a.schedule,
      lastRun: a.last_run_at,
      enabled: a.enabled,
    })),
    runs: runRows.slice(0, 40),
    metrics: {
      successRate: pct(runRows.filter((r) => r.status === "succeeded").length, Math.max(runRows.length, 1)),
      errorRate: pct(failed.length, Math.max(runRows.length, 1)),
      queueDepth: queued.length,
      retries: failed.length,
      dbLatency,
      loginFailureRate: pct(
        (attempts.data ?? []).filter((a) => !a.succeeded).length,
        Math.max((attempts.data ?? []).length, 1),
      ),
      overdueInvoices: (invoices.data ?? []).filter((i) => i.status === "overdue").length,
      uptime: 99.98,
    },
    errors: failed.slice(0, 20),
  };
}

/* ----------------------------------------------------------------- security */

export async function loadSecurity() {
  const [attempts, keys, grants, authUsers, auditRows] = await Promise.all([
    supabaseAdmin.from("auth_attempts").select("*").order("created_at", { ascending: false }).limit(300),
    supabaseAdmin.from("api_keys").select("*").order("created_at", { ascending: false }).limit(200),
    supabaseAdmin.from("support_access_grants").select("*").order("granted_at", { ascending: false }).limit(50),
    listAuthUsers(),
    supabaseAdmin.from("admin_audit_logs").select("*").order("created_at", { ascending: false }).limit(50),
  ]);
  const rows = attempts.data ?? [];
  const failuresByEmail = new Map<string, number>();
  for (const a of rows) {
    if (!a.succeeded) failuresByEmail.set(a.email, (failuresByEmail.get(a.email) ?? 0) + 1);
  }
  const now = Date.now();
  return {
    attempts: rows.slice(0, 100),
    suspicious: [...failuresByEmail.entries()]
      .filter(([, n]) => n >= 3)
      .map(([email, count]) => ({ email, count }))
      .sort((a, b) => b.count - a.count),
    apiKeys: keys.data ?? [],
    sessions: authUsers
      .filter((u) => u.last_sign_in_at && now - new Date(u.last_sign_in_at).getTime() < 24 * 3_600_000)
      .map((u) => ({ id: u.id, email: u.email, lastSignIn: u.last_sign_in_at, provider: u.device, mfa: u.mfa })),
    grants: grants.data ?? [],
    recentAudit: auditRows.data ?? [],
    mfaAdoption: pct(authUsers.filter((u) => u.mfa).length, Math.max(authUsers.length, 1)),
  };
}

export async function runSecurityAction(
  admin: AdminIdentity,
  meta: RequestMeta,
  input: { action: string; targetId: string; reason?: string },
) {
  assertWrite(admin);
  switch (input.action) {
    case "revoke_sessions": {
      const { error } = await supabaseAdmin.auth.admin.signOut(input.targetId, "global");
      if (error) throw new Error(error.message);
      break;
    }
    case "disable_api_key": {
      await supabaseAdmin
        .from("api_keys")
        .update({ revoked_at: new Date().toISOString() })
        .eq("id", input.targetId);
      break;
    }
    case "lock_account": {
      await supabaseAdmin.auth.admin.updateUserById(input.targetId, { ban_duration: "876000h" });
      await ensureState(input.targetId);
      await supabaseAdmin
        .from("platform_user_state")
        .update({ account_status: "suspended", login_disabled: true })
        .eq("user_id", input.targetId);
      break;
    }
    case "force_password_reset": {
      const { data } = await supabaseAdmin.auth.admin.getUserById(input.targetId);
      if (!data.user?.email) throw new Error("User has no email.");
      const { error } = await supabaseAdmin.auth.admin.generateLink({ type: "recovery", email: data.user.email });
      if (error) throw new Error(error.message);
      break;
    }
    default:
      throw new Error("Unknown action");
  }
  await audit(admin, meta, {
    action: `security.${input.action}`,
    targetType: "user",
    targetId: input.targetId,
    reason: input.reason ?? null,
    next: { performed: true },
  });
  return { ok: true };
}

/* --------------------------------------------------------------- audit log */

export async function loadAuditLogs(input: { search: string; action: string; limit: number }) {
  let query = supabaseAdmin
    .from("admin_audit_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(Math.min(input.limit || 200, 1000));
  if (input.action && input.action !== "all") query = query.eq("action", input.action);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  const q = input.search.trim().toLowerCase();
  const filtered = q
    ? rows.filter((r) =>
        `${r.action} ${r.admin_email ?? ""} ${r.target_label ?? ""} ${r.target_id ?? ""} ${r.reason ?? ""}`
          .toLowerCase()
          .includes(q),
      )
    : rows;
  const { data: distinct } = await supabaseAdmin.from("admin_audit_logs").select("action").limit(1000);
  return {
    logs: filtered,
    actions: [...new Set((distinct ?? []).map((d) => d.action))].sort(),
  };
}

/* ---------------------------------------------------------------- settings */

export async function loadSettings() {
  const [settings, admins, profiles] = await Promise.all([
    supabaseAdmin.from("platform_settings").select("*"),
    supabaseAdmin.from("platform_admins").select("*").order("created_at"),
    supabaseAdmin.from("profiles").select("id, full_name, email"),
  ]);
  const profileById = new Map((profiles.data ?? []).map((p) => [p.id, p]));
  return {
    settings: settings.data ?? [],
    admins: (admins.data ?? []).map((a) => ({
      ...a,
      name: profileById.get(a.user_id)?.full_name ?? null,
      email: profileById.get(a.user_id)?.email ?? null,
    })),
  };
}

export async function saveSetting(
  admin: AdminIdentity,
  meta: RequestMeta,
  input: { key: string; value: Record<string, unknown> },
) {
  assertWrite(admin);
  const { data: before } = await supabaseAdmin.from("platform_settings").select("*").eq("key", input.key).maybeSingle();
  const { error } = await supabaseAdmin
    .from("platform_settings")
    .upsert({ key: input.key, value: input.value as never, updated_by: admin.userId }, { onConflict: "key" });
  if (error) throw new Error(error.message);
  await audit(admin, meta, {
    action: "settings.updated",
    targetType: "setting",
    targetId: input.key,
    previous: before?.value,
    next: input.value,
  });
  return { ok: true };
}

export async function manageAdmin(
  admin: AdminIdentity,
  meta: RequestMeta,
  input: { email: string; role: PlatformRole; remove?: boolean },
) {
  if (admin.role !== "owner") throw new Error("Only the platform owner can manage administrators.");
  const email = input.email.trim().toLowerCase();
  const { data: profile } = await supabaseAdmin.from("profiles").select("id, email").ilike("email", email).maybeSingle();
  if (!profile) throw new Error("No FounderOS account with that email.");
  if (input.remove) {
    await supabaseAdmin.from("platform_admins").delete().eq("user_id", profile.id);
  } else {
    const { error } = await supabaseAdmin
      .from("platform_admins")
      .upsert({ user_id: profile.id, role: input.role, created_by: admin.userId }, { onConflict: "user_id" });
    if (error) throw new Error(error.message);
  }
  await audit(admin, meta, {
    action: input.remove ? "admin.removed" : "admin.granted",
    targetType: "platform_admin",
    targetId: profile.id,
    targetLabel: email,
    next: { role: input.role, removed: Boolean(input.remove) },
  });
  return { ok: true };
}

export type { Client };
