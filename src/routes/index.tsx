import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Bot,
  Brain,
  Building2,
  CalendarClock,
  LineChart,
  Lock,
  Sparkles,
  Workflow,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/theme-toggle";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "FounderOS — The AI Operating System for Founders" },
      {
        name: "description",
        content:
          "FounderOS gives your company perfect memory, eight specialist AI agents and one cockpit for revenue, pipeline and execution.",
      },
      { property: "og:title", content: "FounderOS — The AI Operating System for Founders" },
      {
        property: "og:description",
        content: "Perfect company memory, AI agents and an execution cockpit for founder-led teams.",
      },
    ],
  }),
  component: Landing,
});

const AGENTS = [
  "CEO", "Sales", "Marketing", "Finance", "Support", "HR", "Operations", "Research",
];

const FEATURES = [
  {
    icon: Brain,
    title: "Long-term company memory",
    body: "Emails, meetings, transcripts, documents and customer history are embedded into one retrievable memory layer. Every answer is grounded in it.",
  },
  {
    icon: Bot,
    title: "Eight specialist agents",
    body: "CEO, Sales, Marketing, Finance, Support, HR, Operations and Research agents, each with their own tools, permissions and task history.",
  },
  {
    icon: LineChart,
    title: "One revenue cockpit",
    body: "MRR, ARR, pipeline, tasks, meetings, AI usage and storage in a single live dashboard built for weekly operating rhythm.",
  },
  {
    icon: CalendarClock,
    title: "Meeting intelligence",
    body: "Recordings become transcripts, summaries, action items and follow-up drafts that flow straight into memory.",
  },
  {
    icon: Workflow,
    title: "Workflow automation",
    body: "Trigger, condition, action, retry and logs — visual automation for the operations you repeat every week.",
  },
  {
    icon: Lock,
    title: "Enterprise from day one",
    body: "Per-organization isolation enforced at the database layer, role-based access, audit logs and encrypted storage.",
  },
];

function Landing() {
  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute inset-0 hero-aura" />
      <div className="pointer-events-none absolute inset-0 grid-backdrop opacity-60" />

      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-lg bg-gradient-amber text-sm font-bold text-primary-foreground">
            F
          </span>
          <span className="text-sm font-semibold tracking-tight">FounderOS</span>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Button asChild variant="ghost" size="sm">
            <Link to="/auth">Sign in</Link>
          </Button>
          <Button asChild size="sm">
            <Link to="/auth">Get started</Link>
          </Button>
        </div>
      </header>

      <section className="relative z-10 mx-auto max-w-6xl px-5 pb-20 pt-12 sm:pt-20">
        <Badge variant="outline" className="animate-fade-in gap-1.5 border-border-strong">
          <Sparkles className="size-3 text-primary" />
          AI operating system · multi-tenant · enterprise ready
        </Badge>

        <h1 className="mt-6 max-w-3xl animate-fade-up text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
          Your company should <span className="text-gradient">remember everything</span> and act on
          it.
        </h1>
        <p className="mt-5 max-w-2xl animate-fade-up text-base text-muted-foreground sm:text-lg">
          FounderOS turns every email, meeting, document and customer signal into durable company
          memory, then puts eight specialist AI agents on top of it — so decisions take minutes, not
          weeks.
        </p>

        <div className="mt-8 flex animate-fade-up flex-wrap items-center gap-3">
          <Button asChild size="lg">
            <Link to="/auth">
              Open your workspace
              <ArrowRight className="size-4" />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link to="/auth">See the dashboard</Link>
          </Button>
        </div>

        <div className="mt-12 flex flex-wrap gap-2">
          {AGENTS.map((agent) => (
            <span
              key={agent}
              className="rounded-full border border-border bg-card/70 px-3 py-1 text-xs text-muted-foreground"
            >
              {agent} Agent
            </span>
          ))}
        </div>
      </section>

      <section className="relative z-10 mx-auto max-w-6xl px-5 pb-24">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <article
              key={title}
              className="group rounded-xl border border-border bg-card p-5 shadow-lift transition-all duration-300 hover:-translate-y-0.5 hover:border-border-strong hover:shadow-glow"
            >
              <span className="grid size-9 place-items-center rounded-lg bg-accent text-accent-foreground">
                <Icon className="size-4" />
              </span>
              <h2 className="mt-4 text-sm font-semibold tracking-tight">{title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="relative z-10 mx-auto max-w-6xl px-5 pb-24">
        <div className="overflow-hidden rounded-2xl border border-border glass p-8 shadow-panel sm:p-12">
          <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-xl font-semibold tracking-tight sm:text-2xl">
                <Building2 className="size-5 text-primary" />
                Start with a fully populated workspace
              </h2>
              <p className="mt-2 max-w-xl text-sm text-muted-foreground">
                Sign in and FounderOS provisions your organization with projects, pipeline,
                customers, meetings, memories and 90 days of metrics so you can evaluate it against
                real operating data.
              </p>
            </div>
            <Button asChild size="lg">
              <Link to="/auth">
                Create workspace
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <footer className="relative z-10 border-t border-border px-5 py-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} FounderOS. All rights reserved.</span>
          <span>Row-level isolation · Audit logs · GDPR ready</span>
        </div>
      </footer>
    </div>
  );
}
