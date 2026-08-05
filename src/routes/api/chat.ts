import { createFileRoute } from "@tanstack/react-router";
import { convertToModelMessages, streamText, type UIMessage } from "ai";
import { createLovableAiGatewayProvider, CHAT_MODEL, embedText, requireGatewayKey } from "@/lib/ai-gateway.server";
import { createUserClient, readBearerToken } from "@/lib/supabase-request.server";

type Body = {
  messages?: UIMessage[];
  conversationId?: string;
  agentKey?: string;
};

const AGENT_BRIEFS: Record<string, string> = {
  ceo: "You are the CEO Agent: strategic, decisive, focused on leverage, runway and prioritisation.",
  sales: "You are the Sales Agent: you own pipeline, outreach and deal strategy.",
  marketing: "You are the Marketing Agent: positioning, campaigns and sharp non-generic copy.",
  finance: "You are the Finance Agent: MRR, runway, invoices and forecasting. Always show the numbers.",
  support: "You are the Support Agent: resolve customer issues precisely and empathetically.",
  hr: "You are the HR Agent: hiring, onboarding and people operations.",
  operations: "You are the Operations Agent: turn intent into processes, owners and automation.",
  research: "You are the Research Agent: gather evidence on markets, competitors and customers, and cite it.",
};

function textOf(message: UIMessage): string {
  return message.parts
    .map((part) => (part.type === "text" ? part.text : ""))
    .join(" ")
    .trim();
}

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const token = readBearerToken(request);
        if (!token) return new Response("Unauthorized", { status: 401 });

        const body = (await request.json()) as Body;
        const messages = body.messages;
        if (!Array.isArray(messages) || messages.length === 0) {
          return new Response("Messages are required", { status: 400 });
        }

        const supabase = createUserClient(token);
        const { data: claims } = await supabase.auth.getClaims(token);
        const userId = claims?.claims?.sub;
        if (!userId) return new Response("Unauthorized", { status: 401 });

        const { data: membership } = await supabase
          .from("org_members")
          .select("org_id")
          .eq("user_id", userId)
          .limit(1)
          .maybeSingle();
        const orgId = membership?.org_id;
        if (!orgId) return new Response("No workspace", { status: 403 });

        let conversationId = body.conversationId ?? null;
        const agentKey = (body.agentKey ?? "ceo") as "ceo";

        if (conversationId) {
          const { data: convo } = await supabase
            .from("conversations")
            .select("id")
            .eq("id", conversationId)
            .eq("org_id", orgId)
            .maybeSingle();
          if (!convo) return new Response("Conversation not found", { status: 404 });
        } else {
          const { data: created, error } = await supabase
            .from("conversations")
            .insert({ org_id: orgId, agent_key: agentKey, created_by: userId })
            .select("id")
            .single();
          if (error) return new Response(error.message, { status: 500 });
          conversationId = created.id;
        }

        const lastUser = [...messages].reverse().find((m) => m.role === "user");
        const question = lastUser ? textOf(lastUser) : "";

        // ---- Memory retrieval: every request grounds on company memory ----
        let memoryBlock = "No stored company memories matched this question yet.";
        let citedIds: string[] = [];
        try {
          const embedding = await embedText(question || "company context");
          const { data: matches } = await supabase.rpc("match_memories", {
            _org: orgId,
            query_embedding: embedding as unknown as string,
            match_count: 6,
          });
          if (matches && matches.length > 0) {
            citedIds = matches.map((m) => m.id);
            memoryBlock = matches
              .map(
                (m, i) =>
                  `[${i + 1}] (${m.source}${m.title ? ` — ${m.title}` : ""}) ${m.content}`,
              )
              .join("\n");
          }
        } catch (error) {
          console.error("memory retrieval failed", error);
        }

        // Fallback: recent memories when nothing is embedded yet.
        if (citedIds.length === 0) {
          const { data: recent } = await supabase
            .from("memories")
            .select("id, title, content, source")
            .eq("org_id", orgId)
            .order("importance", { ascending: false })
            .limit(6);
          if (recent && recent.length > 0) {
            citedIds = recent.map((m) => m.id);
            memoryBlock = recent
              .map((m, i) => `[${i + 1}] (${m.source}${m.title ? ` — ${m.title}` : ""}) ${m.content}`)
              .join("\n");
          }
        }

        const [{ data: deals }, { data: tasks }, { data: metric }] = await Promise.all([
          supabase.from("deals").select("name, value, stage, probability").eq("org_id", orgId).limit(10),
          supabase
            .from("tasks")
            .select("title, status, priority, due_date")
            .eq("org_id", orgId)
            .neq("status", "done")
            .limit(10),
          supabase
            .from("analytics_daily")
            .select("mrr, revenue, active_users")
            .eq("org_id", orgId)
            .order("day", { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);

        const systemPrompt = [
          AGENT_BRIEFS[agentKey] ?? AGENT_BRIEFS["ceo"],
          "You are part of FounderOS, the AI operating system for this company. Answer using the retrieved company memory and live business state below. Cite memories inline as [1], [2] when you use them. If the context does not contain the answer, say so plainly and suggest what to capture next. Be concise, structured and specific. Use markdown.",
          `\n## Retrieved company memory\n${memoryBlock}`,
          `\n## Live business state\nMRR: $${metric?.mrr ?? 0} | Revenue (yesterday): $${metric?.revenue ?? 0} | Active users: ${metric?.active_users ?? 0}`,
          `Open deals: ${(deals ?? []).map((d) => `${d.name} ($${d.value}, ${d.stage}, ${d.probability}%)`).join("; ") || "none"}`,
          `Open tasks: ${(tasks ?? []).map((t) => `${t.title} [${t.status}/${t.priority}${t.due_date ? ` due ${t.due_date}` : ""}]`).join("; ") || "none"}`,
        ].join("\n");

        if (question) {
          const { error: userInsertError } = await supabase.from("messages").insert({
            org_id: orgId,
            conversation_id: conversationId,
            role: "user",
            content: question,
          });
          if (userInsertError) console.error("failed to persist user message", userInsertError);

          await supabase
            .from("conversations")
            .update({ title: question.slice(0, 60), updated_at: new Date().toISOString() })
            .eq("id", conversationId)
            .eq("org_id", orgId)
            .eq("title", "New conversation");
        }

        const gateway = createLovableAiGatewayProvider(requireGatewayKey());
        const result = streamText({
          model: gateway(CHAT_MODEL),
          system: systemPrompt,
          messages: await convertToModelMessages(messages),
        });

        return result.toUIMessageStreamResponse({
          originalMessages: messages,
          headers: { "x-conversation-id": conversationId },
          onFinish: async ({ responseMessage }) => {
            const answer = textOf(responseMessage);
            const { error } = await supabase.from("messages").insert({
              org_id: orgId,
              conversation_id: conversationId,
              role: "assistant",
              content: answer,
              cited_memory_ids: citedIds,
            });
            if (error) console.error("failed to persist assistant message", error);
          },
        });
      },
    },
  },
});
