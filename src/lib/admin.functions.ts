import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

type PlatformRole = Database["public"]["Enums"]["platform_role"];

function meta() {
  const ip =
    getRequestHeader("cf-connecting-ip") ??
    getRequestHeader("x-forwarded-for")?.split(",")[0]?.trim() ??
    null;
  const device = getRequestHeader("user-agent") ?? null;
  return { ip, device };
}

/** Resolves the caller's platform-admin identity. Throws when not an admin. */
export const getAdminSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { requireAdmin } = await import("./admin.server");
    try {
      const admin = await requireAdmin(context.userId);
      return { authorized: true as const, admin };
    } catch {
      return { authorized: false as const, admin: null };
    }
  });

export const getAdminOverview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { requireAdmin, loadOverview } = await import("./admin.server");
    const admin = await requireAdmin(context.userId);
    return { admin, overview: await loadOverview() };
  });

export const getAdminUsers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { filter?: string; search?: string }) => ({
    filter: (input.filter ?? "all").slice(0, 40),
    search: (input.search ?? "").slice(0, 120),
  }))
  .handler(async ({ context, data }) => {
    const { requireAdmin, loadUsers, loadPlans } = await import("./admin.server");
    const admin = await requireAdmin(context.userId);
    const [users, plans] = await Promise.all([loadUsers(data.filter, data.search), loadPlans()]);
    return { admin, ...users, plans };
  });

export const adminUserAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      userId: string;
      action: string;
      amount?: number;
      plan?: string;
      days?: number;
      reason?: string;
      title?: string;
      message?: string;
      fullName?: string;
      jobTitle?: string;
    }) => input,
  )
  .handler(async ({ context, data }) => {
    const { requireAdmin, runUserAction } = await import("./admin.server");
    const admin = await requireAdmin(context.userId);
    return runUserAction(admin, meta(), data as Parameters<typeof runUserAction>[2]);
  });

export const getAdminOrganizations = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { search?: string }) => ({ search: (input.search ?? "").slice(0, 120) }))
  .handler(async ({ context, data }) => {
    const { requireAdmin, loadOrganizations, loadPlans } = await import("./admin.server");
    const admin = await requireAdmin(context.userId);
    const [organizations, plans] = await Promise.all([loadOrganizations(data.search), loadPlans()]);
    return { admin, organizations, plans };
  });

export const adminOrgAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { orgId: string; action: string; plan?: string; name?: string; newOwnerId?: string; reason?: string }) =>
      input,
  )
  .handler(async ({ context, data }) => {
    const { requireAdmin, runOrgAction } = await import("./admin.server");
    const admin = await requireAdmin(context.userId);
    return runOrgAction(admin, meta(), data);
  });

export const adminExportOrg = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { orgId: string }) => input)
  .handler(async ({ context, data }) => {
    const { requireAdmin, exportOrgMetadata, audit } = await import("./admin.server");
    const admin = await requireAdmin(context.userId);
    const payload = await exportOrgMetadata(data.orgId);
    await audit(admin, meta(), {
      action: "org.metadata_exported",
      targetType: "organization",
      targetId: data.orgId,
    });
    return payload;
  });

export const getAdminSubscriptions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { requireAdmin, loadSubscriptions } = await import("./admin.server");
    const admin = await requireAdmin(context.userId);
    return { admin, ...(await loadSubscriptions()) };
  });

export const adminSubscriptionAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      subscriptionId: string;
      action: string;
      plan?: string;
      seats?: number;
      amount?: number;
      reason?: string;
    }) => input,
  )
  .handler(async ({ context, data }) => {
    const { requireAdmin, runSubscriptionAction } = await import("./admin.server");
    const admin = await requireAdmin(context.userId);
    return runSubscriptionAction(admin, meta(), data);
  });

export const adminIssueCredit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { orgId: string; amount: number; reason: string }) => {
    if (!input.reason || input.reason.trim().length < 4) throw new Error("A reason is required.");
    return { orgId: input.orgId, amount: Number(input.amount), reason: input.reason.trim().slice(0, 400) };
  })
  .handler(async ({ context, data }) => {
    const { requireAdmin, issueCredit } = await import("./admin.server");
    const admin = await requireAdmin(context.userId);
    return issueCredit(admin, meta(), data);
  });

export const adminRefundInvoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { invoiceId: string; reason: string }) => {
    if (!input.reason || input.reason.trim().length < 4) throw new Error("A refund reason is required.");
    return { invoiceId: input.invoiceId, reason: input.reason.trim().slice(0, 400) };
  })
  .handler(async ({ context, data }) => {
    const { requireAdmin, refundInvoice } = await import("./admin.server");
    const admin = await requireAdmin(context.userId);
    return refundInvoice(admin, meta(), data);
  });

export const getAdminPlans = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { requireAdmin, loadPlans } = await import("./admin.server");
    const admin = await requireAdmin(context.userId);
    return { admin, plans: await loadPlans() };
  });

export const adminSavePlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      id?: string;
      key: string;
      name: string;
      description?: string;
      priceMonthly: number;
      priceAnnual: number;
      interval: string;
      features: string[];
      limits: Record<string, number>;
      archived?: boolean;
    }) => {
      if (!input.key?.trim() || !input.name?.trim()) throw new Error("Plan key and name are required.");
      return input;
    },
  )
  .handler(async ({ context, data }) => {
    const { requireAdmin, savePlan } = await import("./admin.server");
    const admin = await requireAdmin(context.userId);
    return savePlan(admin, meta(), data);
  });

export const getAdminFlags = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { requireAdmin, loadFlags } = await import("./admin.server");
    const admin = await requireAdmin(context.userId);
    return { admin, ...(await loadFlags()) };
  });

export const adminSetFlag = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { key: string; enabled: boolean; rolloutAt?: string | null }) => input)
  .handler(async ({ context, data }) => {
    const { requireAdmin, setFlag } = await import("./admin.server");
    const admin = await requireAdmin(context.userId);
    return setFlag(admin, meta(), data);
  });

export const adminSetFlagOverride = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { key: string; scopeType: "plan" | "organization" | "user"; scopeId: string; enabled: boolean | null }) =>
      input,
  )
  .handler(async ({ context, data }) => {
    const { requireAdmin, setFlagOverride } = await import("./admin.server");
    const admin = await requireAdmin(context.userId);
    return setFlagOverride(admin, meta(), data);
  });

export const getAdminAnnouncements = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { requireAdmin, loadAnnouncements } = await import("./admin.server");
    const admin = await requireAdmin(context.userId);
    return { admin, ...(await loadAnnouncements()) };
  });

export const adminSaveAnnouncement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      id?: string;
      title: string;
      body: string;
      kind: string;
      audienceType: string;
      audienceId?: string | null;
      scheduledAt?: string | null;
      send?: boolean;
    }) => {
      if (!input.title?.trim() || !input.body?.trim()) throw new Error("Title and message are required.");
      return input;
    },
  )
  .handler(async ({ context, data }) => {
    const { requireAdmin, saveAnnouncement } = await import("./admin.server");
    const admin = await requireAdmin(context.userId);
    return saveAnnouncement(admin, meta(), data);
  });

export const getAdminSupport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { requireAdmin, loadSupport, loadOrganizations } = await import("./admin.server");
    const admin = await requireAdmin(context.userId);
    const [support, organizations] = await Promise.all([loadSupport(), loadOrganizations("")]);
    return { admin, ...support, organizations };
  });

export const adminTicketAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      ticketId: string;
      action: string;
      status?: string;
      assignee?: string;
      body?: string;
      internal?: boolean;
      priority?: string;
    }) => input,
  )
  .handler(async ({ context, data }) => {
    const { requireAdmin, runTicketAction } = await import("./admin.server");
    const admin = await requireAdmin(context.userId);
    return runTicketAction(admin, meta(), data);
  });

export const adminGrantSupportAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { orgId: string; reason: string; hours: number; ticketId?: string | null }) => input)
  .handler(async ({ context, data }) => {
    const { requireAdmin, grantSupportAccess } = await import("./admin.server");
    const admin = await requireAdmin(context.userId);
    return grantSupportAccess(admin, meta(), data);
  });

export const adminRevokeSupportAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { grantId: string }) => input)
  .handler(async ({ context, data }) => {
    const { requireAdmin, revokeSupportAccess } = await import("./admin.server");
    const admin = await requireAdmin(context.userId);
    return revokeSupportAccess(admin, meta(), data.grantId);
  });

export const getAdminAnalytics = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { days?: number }) => ({ days: Math.min(Math.max(input.days ?? 30, 7), 180) }))
  .handler(async ({ context, data }) => {
    const { requireAdmin, loadAnalytics } = await import("./admin.server");
    const admin = await requireAdmin(context.userId);
    return { admin, analytics: await loadAnalytics(data.days) };
  });

export const getAdminSystemHealth = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { requireAdmin, loadSystemHealth } = await import("./admin.server");
    const admin = await requireAdmin(context.userId);
    return { admin, health: await loadSystemHealth() };
  });

export const getAdminSecurity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { requireAdmin, loadSecurity } = await import("./admin.server");
    const admin = await requireAdmin(context.userId);
    return { admin, security: await loadSecurity() };
  });

export const adminSecurityAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { action: string; targetId: string; reason?: string }) => input)
  .handler(async ({ context, data }) => {
    const { requireAdmin, runSecurityAction } = await import("./admin.server");
    const admin = await requireAdmin(context.userId);
    return runSecurityAction(admin, meta(), data);
  });

export const getAdminAuditLogs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { search?: string; action?: string; limit?: number }) => ({
    search: (input.search ?? "").slice(0, 120),
    action: input.action ?? "all",
    limit: input.limit ?? 200,
  }))
  .handler(async ({ context, data }) => {
    const { requireAdmin, loadAuditLogs } = await import("./admin.server");
    const admin = await requireAdmin(context.userId);
    return { admin, ...(await loadAuditLogs(data)) };
  });

export const getAdminSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { requireAdmin, loadSettings } = await import("./admin.server");
    const admin = await requireAdmin(context.userId);
    return { admin, ...(await loadSettings()) };
  });

export const adminSaveSetting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { key: string; value: Record<string, unknown> }) => input)
  .handler(async ({ context, data }) => {
    const { requireAdmin, saveSetting } = await import("./admin.server");
    const admin = await requireAdmin(context.userId);
    return saveSetting(admin, meta(), data);
  });

export const adminManageAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { email: string; role: PlatformRole; remove?: boolean }) => {
    if (!input.email?.includes("@")) throw new Error("Enter a valid email.");
    return input;
  })
  .handler(async ({ context, data }) => {
    const { requireAdmin, manageAdmin } = await import("./admin.server");
    const admin = await requireAdmin(context.userId);
    return manageAdmin(admin, meta(), data);
  });
