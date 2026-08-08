import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Activity,
  Banknote,
  Brain,
  CalendarDays,
  CircleDollarSign,
  Database,
  Gauge,
  ListChecks,
  Sparkles,
  Target,
  TrendingUp,
  Users,
} from "lucide-react";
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
import { getDashboard } from "@/lib/workspace.functions";
import { getWeeklyRevenue } from "@/lib/agents.functions";

import { AppShell } from "@/components/app-shell";
import { KpiCard } from "@/components/kpi-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — FounderOS" },
      {
        name: "description",
        content: "Live revenue, pipeline, execution and AI usage for your organization.",
      },
      { property: "og:title", content: "Dashboard — FounderOS" },
      { property: "og:description", content: "Your company's operating cockpit." },
    ],
  }),
  component: DashboardPage,
});

const STAGE_ORDER = ["lead", "qualified", "proposal", "negotiation", "won"] as const;

function money(value: number) {
  if (Math.abs(value) >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (Math.abs(value) >= 1_000) return `$${(value / 1_000).toFixed(1)}K`;
  return `$${value.toFixed(0)}`;
}

function DashboardPage() {
  const fetchDashboard = useServerFn(getDashboard);
  const fetchWeekly = useServerFn(getWeeklyRevenue);
  const { data, isPending, error } = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => fetchDashboard({ data: undefined }),
  });
  const weeklyQuery = useQuery({
    queryKey: ["weekly-revenue"],
    queryFn: () => fetchWeekly({ data: undefined }),
  });
  const weekly = weeklyQuery.data?.weekly ?? [];
  const latestWeek = weekly[weekly.length - 1];
  const priorWeek = weekly[weekly.length - 2];
  const weekDelta =
    latestWeek && priorWeek && Number(priorWeek.revenue) > 0
      ? ((Number(latestWeek.revenue) - Number(priorWeek.revenue)) / Number(priorWeek.revenue)) * 100
      : undefined;


  if (error) {
    return (
      <AppShell title="Dashboard">
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
          {error instanceof Error ? error.message : "Failed to load dashboard"}
        </div>
      </AppShell>
    );
  }

  if (isPending || !data) {
    return (
      <AppShell title="Dashboard" subtitle="Preparing your workspace…">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
        <Skeleton className="mt-4 h-72 rounded-xl" />
      </AppShell>
    );
  }

  const { workspace, kpis, series, pipeline, tasks, meetings, notifications, activities } = data;

  const chartData = series.slice(-45).map((row) => ({
    label: row.day.slice(5),
    mrr: row.mrr,
    revenue: row.revenue,
  }));

  const stageData = STAGE_ORDER.map((stage) => ({
    stage: stage.charAt(0).toUpperCase() + stage.slice(1),
    value: pipeline
      .filter((deal) => deal.stage === stage)
      .reduce((sum, deal) => sum + Number(deal.value), 0),
  }));

  const unread = notifications.filter((n) => !n.read_at).length;

  return (
    <AppShell
      title={`Good to see you${workspace.fullName ? `, ${workspace.fullName.split(" ")[0]}` : ""}`}
      subtitle={`${workspace.orgName} · ${workspace.role} · ${kpis.activeCustomers} active customers`}
      orgName={workspace.orgName}
      plan={workspace.plan}
      userName={workspace.fullName}
      unread={unread}
      actions={
        <Button asChild size="sm" className="hidden sm:inline-flex">
          <Link to="/chat">
            <Sparkles className="size-4" />
            Ask FounderOS
          </Link>
        </Button>
      }
    >
      <div className="grid animate-fade-up gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="MRR" value={money(kpis.mrr)} delta={kpis.mrrDelta} hint="vs 30 days ago" icon={CircleDollarSign} />
        <KpiCard label="ARR" value={money(kpis.arr)} hint="annualised run rate" icon={TrendingUp} />
        <KpiCard label="Revenue (30d)" value={money(kpis.revenue30)} hint="collected" icon={Banknote} />
        <KpiCard
          label="Revenue this week"
          value={money(Number(latestWeek?.revenue ?? 0))}
          {...(weekDelta !== undefined ? { delta: weekDelta } : {})}
          hint={latestWeek ? `week of ${latestWeek.week_start} · closes Sunday` : "closes Sunday 23:55 UTC"}
          icon={CalendarDays}
        />

        <KpiCard label="Pipeline" value={money(kpis.pipelineValue)} hint={`${money(kpis.weightedPipeline)} weighted`} icon={Target} />
        <KpiCard label="Open tasks" value={String(kpis.openTasks)} hint={`${kpis.overdueTasks} overdue`} icon={ListChecks} />
        <KpiCard label="Meetings" value={String(meetings.length)} hint="recent, summarised" icon={CalendarDays} />
        <KpiCard label="AI usage (30d)" value={`${(kpis.aiTokens30 / 1000).toFixed(0)}K tok`} hint="across all agents" icon={Gauge} />
        <KpiCard label="Memory" value={`${kpis.memoryCount} items`} hint={`${kpis.storageMb.toFixed(0)} MB stored`} icon={Brain} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <section className="rounded-xl border border-border bg-card p-5 shadow-lift lg:col-span-2">
          <header className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">Recurring revenue</h2>
              <p className="text-xs text-muted-foreground">Last 45 days · MRR and daily revenue</p>
            </div>
            <Badge variant="outline">{money(kpis.mrr)} MRR</Badge>
          </header>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ left: -18, right: 6, top: 6 }}>
                <defs>
                  <linearGradient id="mrrFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--border)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} interval={6} />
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
                <Area type="monotone" dataKey="mrr" stroke="var(--chart-1)" strokeWidth={2} fill="url(#mrrFill)" />
                <Area type="monotone" dataKey="revenue" stroke="var(--chart-2)" strokeWidth={1.5} fillOpacity={0} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-5 shadow-lift">
          <header className="mb-4">
            <h2 className="text-sm font-semibold tracking-tight">Pipeline by stage</h2>
            <p className="text-xs text-muted-foreground">{pipeline.length} deals tracked</p>
          </header>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stageData} margin={{ left: -20, right: 6, top: 6 }}>
                <CartesianGrid stroke="var(--border)" vertical={false} />
                <XAxis dataKey="stage" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} />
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
                <Bar dataKey="value" fill="var(--chart-1)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <section className="rounded-xl border border-border bg-card p-5 shadow-lift">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold tracking-tight">
            <ListChecks className="size-4 text-primary" />
            Focus tasks
          </h2>
          <ul className="space-y-3">
            {tasks.map((task) => (
              <li key={task.id} className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm">{task.title}</p>
                  <p className="text-xs capitalize text-muted-foreground">
                    {task.status.replace("_", " ")}
                    {task.due_date ? ` · due ${task.due_date}` : ""}
                  </p>
                </div>
                <Badge
                  variant={task.priority === "urgent" ? "destructive" : "outline"}
                  className="shrink-0 capitalize"
                >
                  {task.priority}
                </Badge>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl border border-border bg-card p-5 shadow-lift">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold tracking-tight">
            <CalendarDays className="size-4 text-primary" />
            Recent meetings
          </h2>
          <ul className="space-y-4">
            {meetings.map((meeting) => (
              <li key={meeting.id}>
                <p className="text-sm font-medium">{meeting.title}</p>
                <p className="text-xs text-muted-foreground">
                  {new Date(meeting.starts_at).toLocaleString()} · {meeting.duration_minutes}m
                </p>
                {meeting.summary ? (
                  <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-muted-foreground">
                    {meeting.summary}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl border border-border bg-card p-5 shadow-lift">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold tracking-tight">
            <Activity className="size-4 text-primary" />
            Team activity
          </h2>
          <ul className="space-y-3">
            {activities.map((item) => (
              <li key={item.id} className="flex gap-3">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
                <div className="min-w-0">
                  <p className="text-sm leading-snug">{item.summary}</p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(item.created_at).toLocaleDateString()} · {item.entity_type}
                  </p>
                </div>
              </li>
            ))}
          </ul>

          <h2 className="mb-3 mt-6 flex items-center gap-2 text-sm font-semibold tracking-tight">
            <Users className="size-4 text-primary" />
            Notifications
          </h2>
          <ul className="space-y-2">
            {notifications.slice(0, 3).map((n) => (
              <li key={n.id} className="rounded-lg border border-border bg-elevated/60 px-3 py-2">
                <p className="text-sm">{n.title}</p>
                {n.body ? <p className="text-xs text-muted-foreground">{n.body}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <p className="mt-6 flex items-center gap-2 text-xs text-muted-foreground">
        <Database className="size-3.5" />
        All figures are scoped to {workspace.orgName} and enforced by row-level isolation.
      </p>
    </AppShell>
  );
}
