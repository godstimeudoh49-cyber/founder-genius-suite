import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import ReactMarkdown from "react-markdown";
import { Bot, CalendarClock, Loader2, Play, Workflow, Zap } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { getAgentsWorkspace, runAgentNow, updateAgentAutomation } from "@/lib/agents.functions";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/agents")({
  head: () => ({
    meta: [
      { title: "AI Automation Agents — FounderOS" },
      {
        name: "description",
        content:
          "Autonomous CEO, Sales, Finance and Research agents that run on a schedule, create tasks and close out weekly revenue.",
      },
      { property: "og:title", content: "AI Automation Agents — FounderOS" },
      { property: "og:description", content: "Agents that run your company while you sleep." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AgentsPage,
});

const SCHEDULES = ["manual", "daily", "weekly"] as const;

function money(value: number) {
  if (Math.abs(value) >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (Math.abs(value) >= 1_000) return `$${(value / 1_000).toFixed(1)}K`;
  return `$${value.toFixed(0)}`;
}

function AgentsPage() {
  const queryClient = useQueryClient();
  const fetchAgents = useServerFn(getAgentsWorkspace);
  const runAgent = useServerFn(runAgentNow);
  const updateAgent = useServerFn(updateAgentAutomation);
  const [instruction, setInstruction] = useState("");
  const [selected, setSelected] = useState<string | null>(null);

  const { data, isPending, error } = useQuery({
    queryKey: ["agents"],
    queryFn: () => fetchAgents({ data: undefined }),
  });

  const run = useMutation({
    mutationFn: (input: { agentKey: string; instruction?: string }) =>
      runAgent({
        data: {
          agentKey: input.agentKey as never,
          ...(input.instruction ? { instruction: input.instruction } : {}),
        },
      }),
    onSuccess: () => {
      toast.success("Agent run complete — tasks and memory updated");
      setInstruction("");
      void queryClient.invalidateQueries({ queryKey: ["agents"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["tasks"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Agent run failed"),
  });

  const schedule = useMutation({
    mutationFn: (input: { agentKey: string; schedule?: string; enabled?: boolean }) =>
      updateAgent({
        data: {
          agentKey: input.agentKey as never,
          ...(input.schedule ? { schedule: input.schedule as never } : {}),
          ...(typeof input.enabled === "boolean" ? { enabled: input.enabled } : {}),
        },
      }),
    onSuccess: () => {
      toast.success("Automation updated");
      void queryClient.invalidateQueries({ queryKey: ["agents"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Update failed"),
  });

  if (error) {
    return (
      <AppShell title="Automation Agents">
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
          {error instanceof Error ? error.message : "Failed to load agents"}
        </div>
      </AppShell>
    );
  }

  if (isPending || !data) {
    return (
      <AppShell title="Automation Agents" subtitle="Loading your agent fleet…">
        <div className="grid gap-4 lg:grid-cols-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-40 rounded-xl" />
          ))}
        </div>
      </AppShell>
    );
  }

  const { workspace, agents, runs, weekly, canManageAgents } = data;
  const active = selected ?? agents[0]?.key ?? null;
  const activeRuns = runs.filter((r) => r.agent_key === active);
  const latest = weekly[weekly.length - 1];
  const previous = weekly[weekly.length - 2];
  const delta =
    latest && previous && Number(previous.revenue) > 0
      ? ((Number(latest.revenue) - Number(previous.revenue)) / Number(previous.revenue)) * 100
      : null;

  const weeklyChart = weekly.map((w) => ({
    label: w.week_start.slice(5),
    revenue: Number(w.revenue),
    mrr: Number(w.mrr_end),
  }));

  return (
    <AppShell
      title="Automation Agents"
      subtitle={`${agents.filter((a) => a.schedule !== "manual" && a.enabled).length} automations scheduled · ${runs.length} recent runs`}
      orgName={workspace.orgName}
      plan={workspace.plan}
      userName={workspace.fullName}
    >
      <section className="grid animate-fade-up gap-4 lg:grid-cols-3">
        <div className="hairline rounded-xl bg-card p-5 shadow-lift">
          <p className="micro-label text-muted-foreground">Revenue this week</p>
          <p className="metric mt-2 text-3xl">{money(Number(latest?.revenue ?? 0))}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {latest ? `${latest.week_start} → ${latest.week_end}` : "no data yet"}
            {delta !== null ? ` · ${delta >= 0 ? "+" : ""}${delta.toFixed(1)}% vs last week` : ""}
          </p>
        </div>
        <div className="hairline rounded-xl bg-card p-5 shadow-lift">
          <p className="micro-label text-muted-foreground">MRR at week close</p>
          <p className="metric mt-2 text-3xl">{money(Number(latest?.mrr_end ?? 0))}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {latest?.deals_won ?? 0} deals won · {money(Number(latest?.deals_won_value ?? 0))}
          </p>
        </div>
        <div className="hairline rounded-xl bg-card p-5 shadow-lift">
          <p className="micro-label text-muted-foreground">Weekly close-out</p>
          <p className="mt-2 flex items-center gap-2 text-sm">
            <CalendarClock className="size-4 text-primary" />
            Sundays 23:55 UTC, automatically
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {weekly.length} weeks of closed revenue history recorded.
          </p>
        </div>
      </section>

      <section className="hairline mt-4 rounded-xl bg-card p-5 shadow-lift">
        <header className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold tracking-tight">Weekly revenue, closed each week</h2>
            <p className="text-xs text-muted-foreground">Revenue collected per week and MRR at week end</p>
          </div>
          <Badge variant="outline">{money(Number(latest?.revenue ?? 0))} latest</Badge>
        </header>
        <div className="h-60">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={weeklyChart} margin={{ left: -18, right: 6, top: 6 }}>
              <defs>
                <linearGradient id="weeklyFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="var(--border)" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{
                  background: "var(--popover)",
                  border: "1px solid var(--border)",
                  borderRadius: 12,
                  fontSize: 12,
                  color: "var(--popover-foreground)",
                }}
              />
              <Area type="monotone" dataKey="revenue" stroke="var(--chart-1)" strokeWidth={2} fill="url(#weeklyFill)" />
              <Area type="monotone" dataKey="mrr" stroke="var(--chart-2)" strokeWidth={1.5} fillOpacity={0} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <section className="lg:col-span-2">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold tracking-tight">
            <Bot className="size-4 text-primary" />
            Agent fleet
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {agents.map((agent) => (
              <article
                key={agent.id}
                className={cn(
                  "hairline rounded-xl bg-card p-4 shadow-lift transition-all duration-200",
                  active === agent.key && "ring-1 ring-primary/50",
                )}
              >
                <header className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSelected(agent.key)}
                    className="text-left text-sm font-semibold tracking-tight hover:text-primary"
                  >
                    {agent.name}
                  </button>
                  <Badge variant={agent.enabled ? "outline" : "secondary"} className="shrink-0 capitalize">
                    {agent.schedule}
                  </Badge>
                </header>
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                  {agent.objective ?? agent.description ?? "Autonomous operator."}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {agent.last_run_at ? `Last run ${new Date(agent.last_run_at).toLocaleString()}` : "Never run"}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {SCHEDULES.map((option) => (
                    <Button
                      key={option}
                      size="sm"
                      variant={agent.schedule === option ? "default" : "outline"}
                      className="h-7 px-2 text-xs capitalize"
                      disabled={!canManageAgents || schedule.isPending}
                      onClick={() => schedule.mutate({ agentKey: agent.key, schedule: option })}
                    >
                      {option}
                    </Button>
                  ))}
                  <Button
                    size="sm"
                    variant="secondary"
                    className="ml-auto h-7 px-2 text-xs"
                    disabled={!canManageAgents || run.isPending}
                    onClick={() => {
                      setSelected(agent.key);
                      run.mutate({ agentKey: agent.key });
                    }}
                  >
                    {run.isPending && run.variables?.agentKey === agent.key ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Play className="size-3.5" />
                    )}
                    Run now
                  </Button>
                </div>
              </article>
            ))}
          </div>

          <div className="hairline mt-4 rounded-xl bg-card p-4 shadow-lift">
            <p className="micro-label mb-2 text-muted-foreground">One-off instruction</p>
            {!canManageAgents && (
              <p className="mb-2 text-xs text-muted-foreground">
                Read-only access — only workspace owners, admins and managers can run agents or change schedules.
              </p>
            )}
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                value={instruction}
                onChange={(event) => setInstruction(event.target.value)}
                placeholder={`Tell the ${agents.find((a) => a.key === active)?.name ?? "agent"} exactly what to do…`}
              />
              <Button
                disabled={!canManageAgents || !active || run.isPending || instruction.trim().length < 4}
                onClick={() => active && run.mutate({ agentKey: active, instruction: instruction.trim() })}
              >
                {run.isPending ? <Loader2 className="size-4 animate-spin" /> : <Zap className="size-4" />}
                Run agent
              </Button>
            </div>
          </div>
        </section>

        <section className="hairline rounded-xl bg-card p-5 shadow-lift">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold tracking-tight">
            <Workflow className="size-4 text-primary" />
            Run history
          </h2>
          {activeRuns.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No runs yet for this agent. Hit “Run now” to see it work.
            </p>
          ) : (
            <ul className="space-y-4">
              {activeRuns.slice(0, 8).map((item) => (
                <li key={item.id} className="hairline rounded-lg bg-elevated/50 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <Badge
                      variant={item.status === "failed" ? "destructive" : "outline"}
                      className="capitalize"
                    >
                      {item.status}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {new Date(item.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-2 text-xs font-medium">{item.input}</p>
                  {item.output ? (
                    <div className="prose-chat mt-2 text-xs">
                      <ReactMarkdown>{item.output}</ReactMarkdown>
                    </div>
                  ) : null}
                  {item.tokens_used ? (
                    <p className="mt-2 text-[11px] text-muted-foreground">{item.tokens_used} tokens</p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="hairline mt-4 rounded-xl bg-card p-5 shadow-lift">
        <h2 className="mb-3 text-sm font-semibold tracking-tight">Deals won per closed week</h2>
        <div className="h-52">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weekly.map((w) => ({ label: w.week_start.slice(5), won: Number(w.deals_won_value) }))} margin={{ left: -20, right: 6, top: 6 }}>
              <CartesianGrid stroke="var(--border)" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{
                  background: "var(--popover)",
                  border: "1px solid var(--border)",
                  borderRadius: 12,
                  fontSize: 12,
                  color: "var(--popover-foreground)",
                }}
              />
              <Bar dataKey="won" fill="var(--chart-1)" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </AppShell>
  );
}
