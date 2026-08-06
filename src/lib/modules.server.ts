import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { CHAT_MODEL, embedText, requireGatewayKey } from "./ai-gateway.server";

type Client = SupabaseClient<Database>;
type Enums = Database["public"]["Enums"];

function check<T>(result: {
  data: T | null;
  error: { message: string } | null;
}): NonNullable<T> {
  if (result.error) throw new Error(result.error.message);
  if (result.data === null || result.data === undefined) throw new Error("Record not found");
  return result.data as NonNullable<T>;
}



async function logActivity(
  supabase: Client,
  orgId: string,
  actorId: string,
  entityType: string,
  entityId: string | null,
  kind: string,
  summary: string,
) {
  await supabase.from("activities").insert({
    org_id: orgId,
    actor_id: actorId,
    entity_type: entityType,
    entity_id: entityId,
    kind,
    summary,
  });
}

/** Non-streaming completion through the Lovable AI Gateway. */
async function complete(system: string, user: string): Promise<string> {
  const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Lovable-API-Key": requireGatewayKey(),
    },
    body: JSON.stringify({
      model: CHAT_MODEL,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!response.ok) {
    throw new Error(`AI request failed (${response.status}): ${await response.text()}`);
  }
  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return payload.choices?.[0]?.message?.content ?? "";
}

async function rememberText(
  supabase: Client,
  orgId: string,
  userId: string,
  source: Enums["memory_source"],
  sourceId: string | null,
  title: string,
  content: string,
  importance = 3,
) {
  let embedding: string | null = null;
  try {
    embedding = JSON.stringify(await embedText(content));
  } catch (error) {
    console.error("[memory] embedding failed", error);
  }
  await supabase.from("memories").insert({
    org_id: orgId,
    source,
    source_id: sourceId,
    title,
    content: content.slice(0, 20000),
    importance,
    created_by: userId,
    ...(embedding ? { embedding } : {}),
  });
}

/* ------------------------------------------------------------------ CRM */

export async function loadCrm(supabase: Client, orgId: string) {
  const [companies, leads, customers, deals] = await Promise.all([
    supabase
      .from("companies")
      .select("id, name, domain, industry, size, location, created_at")
      .eq("org_id", orgId)
      .order("name"),
    supabase
      .from("leads")
      .select("id, full_name, email, phone, title, source, score, status, company_id, created_at")
      .eq("org_id", orgId)
      .order("score", { ascending: false }),
    supabase
      .from("customers")
      .select("id, name, email, mrr, status, health_score, started_at, company_id")
      .eq("org_id", orgId)
      .order("mrr", { ascending: false }),
    supabase
      .from("deals")
      .select(
        "id, name, value, currency, stage, probability, expected_close, company_id, lead_id, updated_at",
      )
      .eq("org_id", orgId)
      .order("value", { ascending: false }),
  ]);

  return {
    companies: check(companies) ?? [],
    leads: check(leads) ?? [],
    customers: check(customers) ?? [],
    deals: check(deals) ?? [],
  };
}

export async function moveDeal(
  supabase: Client,
  orgId: string,
  userId: string,
  dealId: string,
  stage: Enums["deal_stage"],
) {
  const deal = check(
    await supabase
      .from("deals")
      .update({ stage })
      .eq("org_id", orgId)
      .eq("id", dealId)
      .select("id, name, value")
      .single(),
  );
  await logActivity(
    supabase,
    orgId,
    userId,
    "deal",
    deal.id,
    "deal_stage_changed",
    `${deal.name} moved to ${stage}`,
  );
  return deal;
}

export async function createDeal(
  supabase: Client,
  orgId: string,
  userId: string,
  input: {
    name: string;
    value: number;
    stage: Enums["deal_stage"];
    probability: number;
    companyId?: string | null;
    expectedClose?: string | null;
  },
) {
  const deal = check(
    await supabase
      .from("deals")
      .insert({
        org_id: orgId,
        name: input.name,
        value: input.value,
        stage: input.stage,
        probability: input.probability,
        company_id: input.companyId ?? null,
        expected_close: input.expectedClose ?? null,
        owner_id: userId,
      })
      .select("id, name")
      .single(),
  );
  await logActivity(supabase, orgId, userId, "deal", deal.id, "deal_created", `New deal: ${deal.name}`);
  return deal;
}

export async function deleteDeal(supabase: Client, orgId: string, dealId: string) {
  const { error } = await supabase.from("deals").delete().eq("org_id", orgId).eq("id", dealId);
  if (error) throw new Error(error.message);
  return { ok: true };
}

export async function createLead(
  supabase: Client,
  orgId: string,
  userId: string,
  input: {
    fullName: string;
    email?: string | null;
    title?: string | null;
    source?: string | null;
    score: number;
    companyId?: string | null;
  },
) {
  const lead = check(
    await supabase
      .from("leads")
      .insert({
        org_id: orgId,
        full_name: input.fullName,
        email: input.email ?? null,
        title: input.title ?? null,
        source: input.source ?? "manual",
        score: input.score,
        company_id: input.companyId ?? null,
        status: "new",
      })
      .select("id, full_name")
      .single(),
  );
  await logActivity(
    supabase,
    orgId,
    userId,
    "lead",
    lead.id,
    "lead_created",
    `New lead: ${lead.full_name}`,
  );
  return lead;
}

export async function updateLeadStatus(
  supabase: Client,
  orgId: string,
  leadId: string,
  status: string,
) {
  const { error } = await supabase
    .from("leads")
    .update({ status })
    .eq("org_id", orgId)
    .eq("id", leadId);
  if (error) throw new Error(error.message);
  return { ok: true };
}

/* ---------------------------------------------------------------- Tasks */

export async function loadTaskBoard(supabase: Client, orgId: string) {
  const [tasks, projects, members] = await Promise.all([
    supabase
      .from("tasks")
      .select(
        "id, title, description, status, priority, due_date, effort_hours, project_id, assignee_id, updated_at",
      )
      .eq("org_id", orgId)
      .order("updated_at", { ascending: false })
      .limit(400),
    supabase
      .from("projects")
      .select("id, name, status, health, progress, due_date")
      .eq("org_id", orgId)
      .order("name"),
    supabase.from("org_members").select("user_id, role").eq("org_id", orgId),
  ]);

  return {
    tasks: check(tasks) ?? [],
    projects: check(projects) ?? [],
    memberCount: (check(members) ?? []).length,
  };
}

export async function createTask(
  supabase: Client,
  orgId: string,
  userId: string,
  input: {
    title: string;
    status: Enums["task_status"];
    priority: Enums["task_priority"];
    projectId?: string | null;
    dueDate?: string | null;
    description?: string | null;
  },
) {
  const task = check(
    await supabase
      .from("tasks")
      .insert({
        org_id: orgId,
        title: input.title,
        status: input.status,
        priority: input.priority,
        project_id: input.projectId ?? null,
        due_date: input.dueDate ?? null,
        description: input.description ?? null,
        assignee_id: userId,
      })
      .select("id, title")
      .single(),
  );
  await logActivity(supabase, orgId, userId, "task", task.id, "task_created", `Task: ${task.title}`);
  return task;
}

export async function moveTask(
  supabase: Client,
  orgId: string,
  taskId: string,
  status: Enums["task_status"],
) {
  const { error } = await supabase
    .from("tasks")
    .update({
      status,
      completed_at: status === "done" ? new Date().toISOString() : null,
    })
    .eq("org_id", orgId)
    .eq("id", taskId);
  if (error) throw new Error(error.message);
  return { ok: true };
}

export async function deleteTask(supabase: Client, orgId: string, taskId: string) {
  const { error } = await supabase.from("tasks").delete().eq("org_id", orgId).eq("id", taskId);
  if (error) throw new Error(error.message);
  return { ok: true };
}

/* ------------------------------------------------------ Knowledge base */

export async function loadKnowledge(supabase: Client, orgId: string) {
  const [documents, memories, total] = await Promise.all([
    supabase
      .from("documents")
      .select("id, title, mime_type, size_bytes, status, created_at, file_path")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("memories")
      .select("id, title, content, source, importance, created_at")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false })
      .limit(40),
    supabase.from("memories").select("id", { count: "exact", head: true }).eq("org_id", orgId),
  ]);

  return {
    documents: check(documents) ?? [],
    memories: check(memories) ?? [],
    memoryCount: total.count ?? 0,
  };
}

export async function ingestDocument(
  supabase: Client,
  orgId: string,
  userId: string,
  input: { title: string; content: string; mimeType: string; sizeBytes: number },
) {
  const doc = check(
    await supabase
      .from("documents")
      .insert({
        org_id: orgId,
        title: input.title,
        mime_type: input.mimeType,
        size_bytes: input.sizeBytes,
        content: input.content.slice(0, 200000),
        status: "processing",
        uploaded_by: userId,
      })
      .select("id, title")
      .single(),
  );

  await rememberText(
    supabase,
    orgId,
    userId,
    "document",
    doc.id,
    input.title,
    input.content,
    4,
  );

  await supabase.from("documents").update({ status: "indexed" }).eq("id", doc.id);
  await logActivity(
    supabase,
    orgId,
    userId,
    "document",
    doc.id,
    "document_indexed",
    `Indexed document: ${doc.title}`,
  );
  return doc;
}

export async function deleteDocument(supabase: Client, orgId: string, documentId: string) {
  await supabase.from("memories").delete().eq("org_id", orgId).eq("source_id", documentId);
  const { error } = await supabase
    .from("documents")
    .delete()
    .eq("org_id", orgId)
    .eq("id", documentId);
  if (error) throw new Error(error.message);
  return { ok: true };
}

export async function searchMemory(supabase: Client, orgId: string, query: string) {
  const vector = await embedText(query);
  const { data, error } = await supabase.rpc("match_memories", {
    _org: orgId,
    query_embedding: JSON.stringify(vector),
    match_count: 12,
  });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function captureNote(
  supabase: Client,
  orgId: string,
  userId: string,
  input: { title: string; content: string },
) {
  await rememberText(supabase, orgId, userId, "note", null, input.title, input.content, 3);
  return { ok: true };
}

/* ------------------------------------------------------------ Meetings */

export async function loadMeetings(supabase: Client, orgId: string) {
  const { data, error } = await supabase
    .from("meetings")
    .select(
      "id, title, starts_at, duration_minutes, attendees, transcript, summary, action_items, recording_url",
    )
    .eq("org_id", orgId)
    .order("starts_at", { ascending: false })
    .limit(60);
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function createMeeting(
  supabase: Client,
  orgId: string,
  userId: string,
  input: { title: string; startsAt: string; durationMinutes: number; transcript?: string | null },
) {
  const meeting = check(
    await supabase
      .from("meetings")
      .insert({
        org_id: orgId,
        title: input.title,
        starts_at: input.startsAt,
        duration_minutes: input.durationMinutes,
        transcript: input.transcript ?? null,
      })
      .select("id, title")
      .single(),
  );
  await logActivity(
    supabase,
    orgId,
    userId,
    "meeting",
    meeting.id,
    "meeting_created",
    `Meeting logged: ${meeting.title}`,
  );
  return meeting;
}

type ActionItem = { title: string; owner?: string | null; due?: string | null };

export async function summariseMeeting(
  supabase: Client,
  orgId: string,
  userId: string,
  meetingId: string,
) {
  const meeting = check(
    await supabase
      .from("meetings")
      .select("id, title, transcript, starts_at")
      .eq("org_id", orgId)
      .eq("id", meetingId)
      .single(),
  );
  if (!meeting.transcript || meeting.transcript.trim().length < 40) {
    throw new Error("This meeting has no transcript to summarise yet.");
  }

  const raw = await complete(
    "You are FounderOS Meeting Intelligence. Reply with strict JSON only, no markdown fences: " +
      '{"summary": string, "action_items": [{"title": string, "owner": string|null, "due": string|null}]}. ' +
      "The summary is 3-5 tight sentences covering decisions, risks and numbers. Max 8 action items, each imperative.",
    `Meeting: ${meeting.title}\nDate: ${meeting.starts_at}\n\nTranscript:\n${meeting.transcript.slice(0, 24000)}`,
  );

  const jsonText = raw.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  let parsed: { summary?: string; action_items?: ActionItem[] };
  try {
    parsed = JSON.parse(jsonText) as typeof parsed;
  } catch {
    parsed = { summary: raw.trim(), action_items: [] };
  }

  const summary = parsed.summary?.trim() || raw.trim();
  const actionItems = Array.isArray(parsed.action_items) ? parsed.action_items.slice(0, 8) : [];

  const { error } = await supabase
    .from("meetings")
    .update({ summary, action_items: actionItems })
    .eq("org_id", orgId)
    .eq("id", meetingId);
  if (error) throw new Error(error.message);

  await rememberText(
    supabase,
    orgId,
    userId,
    "meeting",
    meetingId,
    `Meeting summary — ${meeting.title}`,
    `${summary}\n\nAction items:\n${actionItems.map((item) => `- ${item.title}`).join("\n")}`,
    4,
  );

  await logActivity(
    supabase,
    orgId,
    userId,
    "meeting",
    meetingId,
    "meeting_summarised",
    `Summarised ${meeting.title}`,
  );

  return { summary, actionItems };
}

export async function pushActionItemsToTasks(
  supabase: Client,
  orgId: string,
  userId: string,
  meetingId: string,
) {
  const meeting = check(
    await supabase
      .from("meetings")
      .select("id, title, action_items")
      .eq("org_id", orgId)
      .eq("id", meetingId)
      .single(),
  );
  const items = (Array.isArray(meeting.action_items) ? meeting.action_items : []) as ActionItem[];
  const rows = items
    .filter((item) => typeof item?.title === "string" && item.title.trim())
    .map((item) => ({
      org_id: orgId,
      title: item.title.trim().slice(0, 200),
      description: `From meeting: ${meeting.title}`,
      status: "todo" as Enums["task_status"],
      priority: "medium" as Enums["task_priority"],
      assignee_id: userId,
      due_date: item.due ?? null,
    }));

  if (rows.length === 0) throw new Error("No action items to push. Generate a summary first.");

  const { error } = await supabase.from("tasks").insert(rows);
  if (error) throw new Error(error.message);

  await logActivity(
    supabase,
    orgId,
    userId,
    "meeting",
    meetingId,
    "action_items_pushed",
    `${rows.length} action items from ${meeting.title} added to tasks`,
  );
  return { created: rows.length };
}
