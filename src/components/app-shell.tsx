import { type ReactNode, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  Bell,
  Bot,
  Brain,
  CalendarDays,
  CreditCard,
  Kanban,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Mic,
  PenLine,
  Settings,
  Sparkles,
  Users,
  Workflow,
  X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

const LIVE_NAV = [
  { to: "/dashboard" as const, label: "Dashboard", icon: LayoutDashboard },
  { to: "/chat" as const, label: "AI Chat", icon: Sparkles },
  { to: "/agents" as const, label: "Automation Agents", icon: Bot },
  { to: "/crm" as const, label: "CRM & Pipeline", icon: Users },
  { to: "/tasks" as const, label: "Tasks", icon: Kanban },
  { to: "/knowledge" as const, label: "Knowledge Base", icon: Brain },
  { to: "/meetings" as const, label: "Meeting Assistant", icon: Mic },
];

const ROADMAP_NAV = [
  { label: "Email Assistant", icon: Mail },
  { label: "Calendar", icon: CalendarDays },
  { label: "Content Studio", icon: PenLine },
  { label: "Analytics", icon: BarChart3 },
  { label: "Workflows", icon: Workflow },
  { label: "Billing", icon: CreditCard },
  { label: "Settings", icon: Settings },
];


type Props = {
  children: ReactNode;
  title: string;
  subtitle?: string | undefined;
  orgName?: string | undefined;
  plan?: string | undefined;
  userName?: string | null | undefined;
  unread?: number | undefined;
  actions?: ReactNode;
};

export function AppShell({
  children,
  title,
  subtitle,
  orgName,
  plan,
  userName,
  unread = 0,
  actions,
}: Props) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="min-h-screen bg-background">
      <div
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[264px] flex-col border-r border-sidebar-border bg-sidebar transition-transform duration-300 lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex items-center justify-between px-5 py-5">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-lg bg-gradient-brand text-sm font-bold text-primary-foreground">
              F
            </span>
            <span className="text-sm font-semibold tracking-tight">FounderOS</span>
          </Link>
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen(false)}>
            <X className="size-4" />
          </Button>
        </div>

        {orgName ? (
          <div className="mx-4 mb-4 rounded-lg border border-sidebar-border bg-elevated/60 px-3 py-2.5">
            <p className="truncate text-sm font-medium">{orgName}</p>
            <p className="text-xs capitalize text-muted-foreground">{plan} plan</p>
          </div>
        ) : null}

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-6">
          {LIVE_NAV.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              onClick={() => setOpen(false)}
              activeProps={{
                className:
                  "bg-sidebar-accent text-sidebar-accent-foreground border-sidebar-border shadow-lift",
              }}
              className="flex items-center gap-3 rounded-lg border border-transparent px-3 py-2 text-sm text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground"
            >
              <Icon className="size-4" />
              {label}
            </Link>
          ))}

          <p className="px-3 pb-1 pt-5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Next modules
          </p>
          {ROADMAP_NAV.map(({ label, icon: Icon }) => (
            <div
              key={label}
              className="flex cursor-not-allowed items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground/60"
              title="Shipping in the next build slice"
            >
              <Icon className="size-4" />
              <span className="flex-1">{label}</span>
              <Badge variant="outline" className="h-4 px-1 text-[10px]">
                soon
              </Badge>
            </div>
          ))}
        </nav>

        <div className="border-t border-sidebar-border px-3 py-3">
          <button
            onClick={signOut}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent/60"
          >
            <LogOut className="size-4" />
            Sign out
          </button>
        </div>
      </div>

      {open ? (
        <div
          className="fixed inset-0 z-40 bg-background/70 backdrop-blur-sm lg:hidden"
          onClick={() => setOpen(false)}
        />
      ) : null}

      <div className="lg:pl-[264px]">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-border glass px-4 py-3 sm:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen(true)}>
            <Menu className="size-4" />
          </Button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-semibold tracking-tight sm:text-lg">{title}</h1>
            {subtitle ? (
              <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
            ) : null}
          </div>
          <div className="flex items-center gap-1.5">
            {actions}
            <div className="relative">
              <Button variant="ghost" size="icon" aria-label="Notifications">
                <Bell className="size-4" />
              </Button>
              {unread > 0 ? (
                <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-primary" />
              ) : null}
            </div>
            <ThemeToggle />
            {userName ? (
              <span className="ml-1 hidden max-w-[140px] truncate text-sm text-muted-foreground sm:inline">
                {userName}
              </span>
            ) : null}
          </div>
        </header>
        <main className="px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
