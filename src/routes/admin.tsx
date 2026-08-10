import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getAdminSession } from "@/lib/admin.functions";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/theme-toggle";

const NAV = [
  { to: "/admin" as const, label: "Overview" },
  { to: "/admin/users" as const, label: "Users" },
  { to: "/admin/organizations" as const, label: "Organizations" },
  { to: "/admin/subscriptions" as const, label: "Subscriptions" },
  { to: "/admin/plans" as const, label: "Plans" },
  { to: "/admin/flags" as const, label: "Feature flags" },
  { to: "/admin/announcements" as const, label: "Announcements" },
  { to: "/admin/support" as const, label: "Support" },
  { to: "/admin/analytics" as const, label: "Analytics" },
  { to: "/admin/system" as const, label: "System" },
  { to: "/admin/security" as const, label: "Security" },
  { to: "/admin/audit" as const, label: "Audit log" },
  { to: "/admin/settings" as const, label: "Settings" },
];

export const Route = createFileRoute("/admin")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Not found" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "description", content: "Page not available." },
    ],
  }),
  component: AdminLayout,
});

function AdminLayout() {
  const session = useServerFn(getAdminSession);
  const { data, isLoading } = useQuery({
    queryKey: ["admin-session"],
    queryFn: () => session({ data: undefined as never }),
    retry: false,
    staleTime: 60_000,
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-8">
        <Skeleton className="h-8 w-52" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!data?.authorized || !data.admin) {
    return (
      <main className="grid min-h-screen place-items-center bg-background px-6">
        <div className="max-w-md text-center">
          <p className="micro-label text-muted-foreground">404</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">This page could not be found</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            The address you requested does not exist.
          </p>
          <Link to="/" className="mt-6 inline-block text-sm text-primary underline-offset-4 hover:underline">
            Back to FounderOS
          </Link>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b border-border glass">
        <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
          <span className="grid size-8 place-items-center rounded-lg bg-gradient-brand text-xs font-bold text-primary-foreground">
            OS
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-sm font-semibold tracking-tight">Super Admin Console</h1>
            <p className="truncate text-xs text-muted-foreground">
              {data.admin.email} · <span className="capitalize">{data.admin.role}</span>
            </p>
          </div>
          <Badge variant="outline" className="hidden sm:inline-flex">
            Internal only
          </Badge>
          <ThemeToggle />
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-2 sm:px-5">
          {NAV.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              activeOptions={{ exact: item.to === "/admin" }}
              activeProps={{ className: "bg-sidebar-accent text-sidebar-accent-foreground" }}
              className="whitespace-nowrap rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent/60"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="px-4 py-6 sm:px-6 lg:px-8">
        <Outlet />
      </main>
    </div>
  );
}
