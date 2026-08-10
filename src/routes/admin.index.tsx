import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { getAdminOverview } from "@/lib/admin.functions";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/admin/")({
  ssr: false,
  component: AdminOverview,
});

function Metric({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="panel rounded-xl border border-border p-4">
      <p className="micro-label text-muted-foreground">{label}</p>
      <p className="metric mt-1 text-2xl font-semibold tracking-tight">{value}</p>
      {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function AdminOverview() {
  const fetchOverview = useServerFn(getAdminOverview);
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-overview"],
    queryFn: () => fetchOverview({ data: undefined as never }),
    refetchInterval: 60_000,
  });

  if (isLoading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 12 }).map((_, i) => (
          <Skeleton key={i} className="h-24 w-full" />
        ))}
      </div>
    );
  }
  if (error || !data) {
    return <p className="text-sm text-destructive">Unable to load platform metrics.</p>;
  }

  const { users, subscriptions: subs, platform, health, revenueSeries, signupSeries, activity, adminActivity } =
    data.overview;
  const money = (n: number) => `$${n.toLocaleString()}`;

  return (
    <div className="space-y-8">
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metric label="Registered users" value={users.total} hint={`${users.newToday} today · ${users.newMonth} this month`} />
        <Metric label="Online now" value={users.online} hint={`${users.offline} offline`} />
        <Metric label="Active / inactive" value={`${users.active} / ${users.inactive}`} hint={`${users.verified} verified`} />
        <Metric label="Suspended" value={users.suspended} hint="Account status locked" />
        <Metric label="MRR" value={money(subs.mrr)} hint={`ARR ${money(subs.arr)}`} />
        <Metric label="Paid subscribers" value={subs.paid} hint={`${subs.trial} trial · ${subs.free} free`} />
        <Metric label="Churn rate" value={`${subs.churnRate}%`} hint={`LTV ${money(subs.ltv)}`} />
        <Metric label="Billing risk" value={`${subs.pastDue} past due`} hint={`${subs.failedPayments} failed · ${subs.refunds} refunds`} />
        <Metric label="Organizations" value={platform.organizations} hint={`${platform.workspaces} workspaces`} />
        <Metric label="AI usage" value={platform.aiTokens.toLocaleString()} hint={`${platform.aiRequests} requests · $${platform.aiCost}`} />
        <Metric label="Storage" value={`${platform.storageMb} MB`} hint={`${platform.documents} documents`} />
        <Metric label="Automations" value={platform.automations} hint={`${platform.voiceMinutes} voice minutes`} />
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="panel rounded-xl border border-border p-4">
          <p className="micro-label text-muted-foreground">Revenue & MRR (90 days)</p>
          <div className="mt-3 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueSeries}>
                <CartesianGrid strokeOpacity={0.1} vertical={false} />
                <XAxis dataKey="day" hide />
                <YAxis hide />
                <Tooltip />
                <Area dataKey="mrr" stroke="hsl(var(--primary))" fill="hsl(var(--primary) / 0.18)" />
                <Area dataKey="revenue" stroke="hsl(var(--muted-foreground))" fill="transparent" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="panel rounded-xl border border-border p-4">
          <p className="micro-label text-muted-foreground">Signups (30 days)</p>
          <div className="mt-3 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={signupSeries}>
                <CartesianGrid strokeOpacity={0.1} vertical={false} />
                <XAxis dataKey="day" hide />
                <YAxis hide />
                <Tooltip />
                <Area dataKey="count" stroke="hsl(var(--primary))" fill="hsl(var(--primary) / 0.18)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metric label="Error rate" value={`${health.errorRate}%`} />
        <Metric label="Queue depth" value={health.queueDepth} />
        <Metric label="Job success" value={`${health.jobSuccessRate}%`} />
        <Metric label="Open tickets" value={health.openTickets} hint={`${health.failedLogins} failed logins`} />
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="panel rounded-xl border border-border p-4">
          <p className="micro-label text-muted-foreground">Live platform activity</p>
          <ul className="mt-3 space-y-3">
            {activity.length === 0 ? (
              <li className="text-sm text-muted-foreground">No activity recorded yet.</li>
            ) : (
              activity.map((a) => (
                <li key={a.id} className="flex items-start gap-3 text-sm">
                  <Badge variant="outline" className="mt-0.5 shrink-0 text-[10px]">
                    {a.entity}
                  </Badge>
                  <span className="min-w-0 flex-1 truncate">{a.summary}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {new Date(a.at).toLocaleTimeString()}
                  </span>
                </li>
              ))
            )}
          </ul>
        </div>
        <div className="panel rounded-xl border border-border p-4">
          <p className="micro-label text-muted-foreground">Recent admin actions</p>
          <ul className="mt-3 space-y-3">
            {adminActivity.length === 0 ? (
              <li className="text-sm text-muted-foreground">No administrative actions yet.</li>
            ) : (
              adminActivity.map((a) => (
                <li key={a.id} className="flex items-start gap-3 text-sm">
                  <span className="font-mono text-xs text-primary">{a.action}</span>
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">
                    {a.target_label ?? "—"} · {a.admin_email ?? "system"}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {new Date(a.created_at).toLocaleString()}
                  </span>
                </li>
              ))
            )}
          </ul>
        </div>
      </section>
    </div>
  );
}
