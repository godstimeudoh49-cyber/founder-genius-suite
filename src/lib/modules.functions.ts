import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

type Enums = Database["public"]["Enums"];

/* -------------------------------------------------------------------- CRM */

export const getCrm = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const { loadCrm } = await import("./modules.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    return { workspace, ...(await loadCrm(context.supabase, workspace.orgId)) };
  });

export const moveDealStage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { dealId: string; stage: Enums["deal_stage"] }) => input)
  .handler(async ({ context, data }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const { moveDeal } = await import("./modules.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    return moveDeal(context.supabase, workspace.orgId, context.userId, data.dealId, data.stage);
  });

export const addDeal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      name: string;
      value: number;
      stage: Enums["deal_stage"];
      probability: number;
      companyId?: string | null;
      expectedClose?: string | null;
    }) => input,
  )
  .handler(async ({ context, data }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const { createDeal } = await import("./modules.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    return createDeal(context.supabase, workspace.orgId, context.userId, data);
  });

export const removeDeal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { dealId: string }) => input)
  .handler(async ({ context, data }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const { deleteDeal } = await import("./modules.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    return deleteDeal(context.supabase, workspace.orgId, data.dealId);
  });

export const addLead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      fullName: string;
      email?: string | null;
      title?: string | null;
      source?: string | null;
      score: number;
      companyId?: string | null;
    }) => input,
  )
  .handler(async ({ context, data }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const { createLead } = await import("./modules.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    return createLead(context.supabase, workspace.orgId, context.userId, data);
  });

export const setLeadStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { leadId: string; status: string }) => input)
  .handler(async ({ context, data }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const { updateLeadStatus } = await import("./modules.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    return updateLeadStatus(context.supabase, workspace.orgId, data.leadId, data.status);
  });

/* ------------------------------------------------------------------ Tasks */

export const getTaskBoard = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const { loadTaskBoard } = await import("./modules.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    return { workspace, ...(await loadTaskBoard(context.supabase, workspace.orgId)) };
  });

export const addTask = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      title: string;
      status: Enums["task_status"];
      priority: Enums["task_priority"];
      projectId?: string | null;
      dueDate?: string | null;
      description?: string | null;
    }) => input,
  )
  .handler(async ({ context, data }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const { createTask } = await import("./modules.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    return createTask(context.supabase, workspace.orgId, context.userId, data);
  });

export const moveTaskStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { taskId: string; status: Enums["task_status"] }) => input)
  .handler(async ({ context, data }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const { moveTask } = await import("./modules.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    return moveTask(context.supabase, workspace.orgId, data.taskId, data.status);
  });

export const removeTask = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { taskId: string }) => input)
  .handler(async ({ context, data }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const { deleteTask } = await import("./modules.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    return deleteTask(context.supabase, workspace.orgId, data.taskId);
  });

/* -------------------------------------------------------------- Knowledge */

export const getKnowledge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const { loadKnowledge } = await import("./modules.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    return { workspace, ...(await loadKnowledge(context.supabase, workspace.orgId)) };
  });

export const indexDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { title: string; content: string; mimeType: string; sizeBytes: number }) => input,
  )
  .handler(async ({ context, data }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const { ingestDocument } = await import("./modules.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    return ingestDocument(context.supabase, workspace.orgId, context.userId, data);
  });

export const removeDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { documentId: string }) => input)
  .handler(async ({ context, data }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const { deleteDocument } = await import("./modules.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    return deleteDocument(context.supabase, workspace.orgId, data.documentId);
  });

export const searchKnowledge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { query: string }) => input)
  .handler(async ({ context, data }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const { searchMemory } = await import("./modules.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    return { results: await searchMemory(context.supabase, workspace.orgId, data.query) };
  });

export const addNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { title: string; content: string }) => input)
  .handler(async ({ context, data }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const { captureNote } = await import("./modules.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    return captureNote(context.supabase, workspace.orgId, context.userId, data);
  });

/* --------------------------------------------------------------- Meetings */

export const getMeetings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const { loadMeetings } = await import("./modules.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    return { workspace, meetings: await loadMeetings(context.supabase, workspace.orgId) };
  });

export const addMeeting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      title: string;
      startsAt: string;
      durationMinutes: number;
      transcript?: string | null;
    }) => input,
  )
  .handler(async ({ context, data }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const { createMeeting } = await import("./modules.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    return createMeeting(context.supabase, workspace.orgId, context.userId, data);
  });

export const generateMeetingSummary = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { meetingId: string }) => input)
  .handler(async ({ context, data }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const { summariseMeeting } = await import("./modules.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    return summariseMeeting(context.supabase, workspace.orgId, context.userId, data.meetingId);
  });

export const pushMeetingActionItems = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { meetingId: string }) => input)
  .handler(async ({ context, data }) => {
    const { loadWorkspace } = await import("./workspace.server");
    const { pushActionItemsToTasks } = await import("./modules.server");
    const workspace = await loadWorkspace(context.supabase, context.userId);
    return pushActionItemsToTasks(context.supabase, workspace.orgId, context.userId, data.meetingId);
  });
