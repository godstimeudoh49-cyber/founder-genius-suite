import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate, useParams } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import ReactMarkdown from "react-markdown";
import { Loader2, Plus, SendHorizontal, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { createConversation, getConversation } from "@/lib/workspace.functions";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const AGENTS = [
  { key: "ceo", label: "CEO" },
  { key: "sales", label: "Sales" },
  { key: "marketing", label: "Marketing" },
  { key: "finance", label: "Finance" },
  { key: "support", label: "Support" },
  { key: "hr", label: "HR" },
  { key: "operations", label: "Operations" },
  { key: "research", label: "Research" },
] as const;

type AgentKey = (typeof AGENTS)[number]["key"];

const PROMPTS = [
  "What should I focus on this week to grow MRR?",
  "Summarise my pipeline and the risks in it.",
  "Draft a follow-up for the largest open deal.",
  "What did we decide about pricing, and why?",
];

export const Route = createFileRoute("/_authenticated/chat/$conversationId")({
  head: () => ({
    meta: [
      { title: "AI Chat — FounderOS" },
      {
        name: "description",
        content: "Conversations with specialist AI agents grounded in your company memory.",
      },
      { property: "og:title", content: "AI Chat — FounderOS" },
      { property: "og:description", content: "Agents that know your business." },
    ],
  }),
  component: ChatPage,
});

function ChatPage() {
  const { conversationId } = useParams({ from: "/_authenticated/chat/$conversationId" });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fetchConversation = useServerFn(getConversation);
  const create = useServerFn(createConversation);

  const { data, isPending } = useQuery({
    queryKey: ["conversation", conversationId],
    queryFn: () => fetchConversation({ data: { conversationId } }),
  });

  const initialAgent = (data?.conversations.find((c) => c.id === conversationId)?.agent_key ??
    "ceo") as AgentKey;
  const [agent, setAgent] = useState<AgentKey>(initialAgent);
  useEffect(() => setAgent(initialAgent), [initialAgent]);

  const initialMessages = useMemo<UIMessage[]>(
    () =>
      (data?.messages ?? [])
        .filter((m) => m.role === "user" || m.role === "assistant")
        .map((m) => ({
          id: m.id,
          role: m.role as "user" | "assistant",
          parts: [{ type: "text" as const, text: m.content }],
        })),
    [data?.messages],
  );

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        headers: async () => {
          const { data: session } = await supabase.auth.getSession();
          return session.session?.access_token
            ? { Authorization: `Bearer ${session.session.access_token}` }
            : {};
        },
        body: () => ({ conversationId, agentKey: agent }),
      }),
    [agent, conversationId],
  );

  return (
    <AppShell
      title="AI Chat"
      subtitle={
        data ? `${data.workspace.orgName} · grounded in company memory` : "Loading conversation…"
      }
      orgName={data?.workspace.orgName}
      plan={data?.workspace.plan}
      userName={data?.workspace.fullName}
      actions={
        <Button
          size="sm"
          variant="outline"
          onClick={async () => {
            const { conversationId: id } = await create({ data: { agentKey: agent } });
            await queryClient.invalidateQueries({ queryKey: ["conversation"] });
            navigate({ to: "/chat/$conversationId", params: { conversationId: id } });
          }}
        >
          <Plus className="size-4" />
          New
        </Button>
      }
    >
      <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
        <aside className="hidden rounded-xl border border-border bg-card p-3 shadow-lift lg:block">
          <p className="px-2 pb-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Conversations
          </p>
          <ul className="space-y-1">
            {(data?.conversations ?? []).map((c) => (
              <li key={c.id}>
                <Link
                  to="/chat/$conversationId"
                  params={{ conversationId: c.id }}
                  className={cn(
                    "block truncate rounded-lg px-2.5 py-2 text-sm transition-colors hover:bg-accent",
                    c.id === conversationId && "bg-accent text-accent-foreground",
                  )}
                >
                  <span className="block truncate">{c.title}</span>
                  <span className="text-[11px] uppercase text-muted-foreground">{c.agent_key}</span>
                </Link>
              </li>
            ))}
          </ul>
        </aside>

        {isPending ? (
          <Skeleton className="h-[70vh] rounded-xl" />
        ) : (
          <ChatWindow
            key={conversationId}
            conversationId={conversationId}
            transport={transport}
            initialMessages={initialMessages}
            agent={agent}
            onAgentChange={setAgent}
          />
        )}
      </div>
    </AppShell>
  );
}

function ChatWindow({
  conversationId,
  transport,
  initialMessages,
  agent,
  onAgentChange,
}: {
  conversationId: string;
  transport: DefaultChatTransport<UIMessage>;
  initialMessages: UIMessage[];
  agent: AgentKey;
  onAgentChange: (agent: AgentKey) => void;
}) {
  const [input, setInput] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const { messages, sendMessage, status } = useChat({
    id: conversationId,
    messages: initialMessages,
    transport,
    onError: (error) => toast.error(error.message || "The agent could not respond."),
  });

  const busy = status === "submitted" || status === "streaming";

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, status]);

  useEffect(() => {
    if (!busy) inputRef.current?.focus();
  }, [busy, conversationId]);

  async function submit(text: string) {
    const value = text.trim();
    if (!value || busy) return;
    setInput("");
    await sendMessage({ text: value });
  }

  return (
    <section className="flex h-[calc(100vh-9rem)] flex-col rounded-xl border border-border bg-card shadow-lift">
      <header className="flex flex-wrap items-center gap-1.5 border-b border-border px-4 py-3">
        {AGENTS.map((option) => (
          <button
            key={option.key}
            onClick={() => onAgentChange(option.key)}
            className={cn(
              "rounded-full border px-2.5 py-1 text-xs transition-colors",
              agent === option.key
                ? "border-primary/50 bg-primary/15 text-primary"
                : "border-border text-muted-foreground hover:bg-accent",
            )}
          >
            {option.label}
          </button>
        ))}
      </header>

      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-6">
        {messages.length === 0 ? (
          <div className="mx-auto max-w-lg pt-10 text-center">
            <span className="mx-auto grid size-11 place-items-center rounded-xl bg-gradient-amber text-primary-foreground">
              <Sparkles className="size-5" />
            </span>
            <h2 className="mt-4 text-lg font-semibold tracking-tight">
              Ask anything about your business
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Answers are grounded in your company memory, live metrics, pipeline and tasks.
            </p>
            <div className="mt-6 grid gap-2 text-left">
              {PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  onClick={() => submit(prompt)}
                  className="rounded-lg border border-border bg-elevated/60 px-3 py-2.5 text-sm transition-colors hover:border-border-strong hover:bg-accent"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {messages.map((message) => {
          const text = message.parts
            .map((part) => (part.type === "text" ? part.text : ""))
            .join("");
          const isUser = message.role === "user";
          return (
            <div
              key={message.id}
              className={cn("flex gap-3", isUser ? "justify-end" : "justify-start")}
            >
              {!isUser ? (
                <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-gradient-amber text-[11px] font-bold text-primary-foreground">
                  AI
                </span>
              ) : null}
              <div
                className={cn(
                  "max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed",
                  isUser
                    ? "bg-primary text-primary-foreground"
                    : "border border-border bg-elevated/70",
                )}
              >
                {isUser ? (
                  <p className="whitespace-pre-wrap">{text}</p>
                ) : (
                  <div className="prose-chat">
                    <ReactMarkdown>{text}</ReactMarkdown>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {status === "submitted" ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            <span>Retrieving company memory…</span>
          </div>
        ) : null}
        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit(input);
        }}
        className="flex items-end gap-2 border-t border-border px-4 py-3"
      >
        <Badge variant="outline" className="mb-2 hidden capitalize sm:inline-flex">
          {agent}
        </Badge>
        <Textarea
          ref={inputRef}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              void submit(input);
            }
          }}
          rows={1}
          placeholder="Ask your agent anything…"
          className="max-h-40 min-h-11 flex-1 resize-none"
        />
        <Button type="submit" size="icon" disabled={busy || !input.trim()} aria-label="Send">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <SendHorizontal className="size-4" />}
        </Button>
      </form>
    </section>
  );
}
