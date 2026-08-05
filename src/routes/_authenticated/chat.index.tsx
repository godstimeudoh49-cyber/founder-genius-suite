import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect } from "react";
import { Loader2 } from "lucide-react";
import { createConversation } from "@/lib/workspace.functions";

export const Route = createFileRoute("/_authenticated/chat/")({
  head: () => ({
    meta: [
      { title: "AI Chat — FounderOS" },
      {
        name: "description",
        content: "Chat with your CEO, Sales, Finance and Research agents, grounded in company memory.",
      },
      { property: "og:title", content: "AI Chat — FounderOS" },
      { property: "og:description", content: "Agents that know your business." },
    ],
  }),
  component: ChatIndex,
});

function ChatIndex() {
  const navigate = useNavigate();
  const create = useServerFn(createConversation);

  useEffect(() => {
    let cancelled = false;
    create({ data: { agentKey: "ceo" } })
      .then(({ conversationId }) => {
        if (!cancelled) {
          navigate({
            to: "/chat/$conversationId",
            params: { conversationId },
            replace: true,
          });
        }
      })
      .catch(() => {
        if (!cancelled) navigate({ to: "/dashboard", replace: true });
      });
    return () => {
      cancelled = true;
    };
  }, [create, navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" />
      Opening a new conversation…
    </div>
  );
}
