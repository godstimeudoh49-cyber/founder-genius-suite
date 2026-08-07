import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Building2, Plus, Search, Trash2 } from "lucide-react";
import { addDeal, addLead, getCrm, moveDealStage, removeDeal, setLeadStatus } from "@/lib/modules.functions";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/crm")({
  head: () => ({
    meta: [
      { title: "CRM & Pipeline — FounderOS" },
      {
        name: "description",
        content:
          "Companies, leads, customers and a weighted deal pipeline for your organization in FounderOS.",
      },
      { property: "og:title", content: "CRM & Pipeline — FounderOS" },
      { property: "og:description", content: "Track every company, lead and deal in one cockpit." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CrmPage,
});

const STAGES = ["lead", "qualified", "proposal", "negotiation", "won", "lost"] as const;
type Stage = (typeof STAGES)[number];

const LEAD_STATUSES = ["new", "working", "qualified", "unqualified"] as const;

function money(value: number) {
  if (Math.abs(value) >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (Math.abs(value) >= 1_000) return `$${(value / 1_000).toFixed(1)}K`;
  return `$${value.toFixed(0)}`;
}

function CrmPage() {
  const fetchCrm = useServerFn(getCrm);
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");

  const { data, isPending, error } = useQuery({
    queryKey: ["crm"],
    queryFn: () => fetchCrm({ data: undefined }),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["crm"] });
    void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  };

  const moveStage = useMutation({
    mutationFn: useServerFn(moveDealStage),
    onSuccess: invalidate,
    onError: (e: Error) => toast.error(e.message),
  });
  const deleteDeal = useMutation({
    mutationFn: useServerFn(removeDeal),
    onSuccess: () => {
      toast.success("Deal removed");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const createDeal = useMutation({
    mutationFn: useServerFn(addDeal),
    onSuccess: () => {
      toast.success("Deal created");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const createLead = useMutation({
    mutationFn: useServerFn(addLead),
    onSuccess: () => {
      toast.success("Lead added");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const leadStatus = useMutation({
    mutationFn: useServerFn(setLeadStatus),
    onSuccess: invalidate,
    onError: (e: Error) => toast.error(e.message),
  });

  const companyName = useMemo(() => {
    const map = new Map<string, string>();
    for (const company of data?.companies ?? []) map.set(company.id, company.name);
    return map;
  }, [data]);

  const term = query.trim().toLowerCase();
  const deals = (data?.deals ?? []).filter((deal) =>
    term ? deal.name.toLowerCase().includes(term) : true,
  );
  const forecast = deals
    .filter((deal) => deal.stage !== "lost")
    .reduce((sum, deal) => sum + Number(deal.value) * (Number(deal.probability) / 100), 0);
  const openValue = deals
    .filter((deal) => deal.stage !== "won" && deal.stage !== "lost")
    .reduce((sum, deal) => sum + Number(deal.value), 0);

  if (error) {
    return (
      <AppShell title="CRM & Pipeline">
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
          {error instanceof Error ? error.message : "Failed to load CRM"}
        </div>
      </AppShell>
    );
  }

  if (isPending || !data) {
    return (
      <AppShell title="CRM & Pipeline" subtitle="Loading your revenue graph…">
        <div className="grid gap-4 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-40 rounded-xl" />
          ))}
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="CRM & Pipeline"
      subtitle={`${data.companies.length} companies · ${data.leads.length} leads · ${data.customers.length} customers`}
      orgName={data.workspace.orgName}
      plan={data.workspace.plan}
      actions={
        <div className="flex items-center gap-2">
          <NewLeadDialog
            companies={data.companies}
            onCreate={(input) => createLead.mutate({ data: input })}
          />
          <NewDealDialog
            companies={data.companies}
            onCreate={(input) => createDeal.mutate({ data: input })}
          />
        </div>
      }
    >
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Open pipeline" value={money(openValue)} />
        <Stat label="Weighted forecast" value={money(forecast)} />
        <Stat
          label="Recurring revenue"
          value={money(data.customers.reduce((sum, c) => sum + Number(c.mrr ?? 0), 0))}
        />
      </div>

      <Tabs defaultValue="pipeline">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="pipeline">Pipeline</TabsTrigger>
            <TabsTrigger value="leads">Leads</TabsTrigger>
            <TabsTrigger value="companies">Companies</TabsTrigger>
            <TabsTrigger value="customers">Customers</TabsTrigger>
          </TabsList>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search records"
              className="pl-9"
            />
          </div>
        </div>

        <TabsContent value="pipeline" className="mt-6">
          <div className="grid gap-3 overflow-x-auto lg:grid-cols-6">
            {STAGES.map((stage) => {
              const column = deals.filter((deal) => deal.stage === stage);
              return (
                <div
                  key={stage}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    const dealId = event.dataTransfer.getData("text/deal");
                    if (dealId) moveStage.mutate({ data: { dealId, stage } });
                  }}
                  className="min-w-[220px] rounded-xl border border-border bg-card/50 p-3"
                >
                  <div className="mb-3 flex items-center justify-between">
                    <span className="micro-label">{stage}</span>
                    <Badge variant="outline">{column.length}</Badge>
                  </div>
                  <div className="space-y-2">
                    {column.map((deal) => (
                      <div
                        key={deal.id}
                        draggable
                        onDragStart={(event) => event.dataTransfer.setData("text/deal", deal.id)}
                        className="group cursor-grab rounded-lg border border-border bg-elevated/70 p-3 transition-colors hover:border-primary/40"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-medium leading-tight">{deal.name}</p>
                          <button
                            type="button"
                            aria-label={`Delete ${deal.name}`}
                            onClick={() => deleteDeal.mutate({ data: { dealId: deal.id } })}
                            className="opacity-0 transition-opacity group-hover:opacity-100"
                          >
                            <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                          </button>
                        </div>
                        <p className="metric mt-2 text-sm">{money(Number(deal.value))}</p>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {deal.probability}% ·{" "}
                          {deal.company_id ? companyName.get(deal.company_id) ?? "—" : "No company"}
                        </p>
                      </div>
                    ))}
                    {column.length === 0 ? (
                      <p className="py-6 text-center text-[11px] text-muted-foreground">
                        Drop deals here
                      </p>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </TabsContent>

        <TabsContent value="leads" className="mt-6">
          <div className="overflow-hidden rounded-xl border border-border">
            <table className="w-full text-sm">
              <thead className="bg-elevated/60 text-left">
                <tr>
                  <Th>Name</Th>
                  <Th>Company</Th>
                  <Th>Source</Th>
                  <Th>Score</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {data.leads
                  .filter((lead) =>
                    term
                      ? lead.full_name.toLowerCase().includes(term) ||
                        (lead.email ?? "").toLowerCase().includes(term)
                      : true,
                  )
                  .map((lead) => (
                    <tr key={lead.id} className="border-t border-border">
                      <Td>
                        <p className="font-medium">{lead.full_name}</p>
                        <p className="text-[11px] text-muted-foreground">{lead.email ?? "—"}</p>
                      </Td>
                      <Td>{lead.company_id ? companyName.get(lead.company_id) ?? "—" : "—"}</Td>
                      <Td className="capitalize">{lead.source ?? "—"}</Td>
                      <Td>
                        <span className="metric">{lead.score ?? 0}</span>
                      </Td>
                      <Td>
                        <div className="flex flex-wrap gap-1">
                          {LEAD_STATUSES.map((status) => (
                            <button
                              key={status}
                              type="button"
                              onClick={() =>
                                leadStatus.mutate({ data: { leadId: lead.id, status } })
                              }
                              className={cn(
                                "rounded-full border px-2 py-0.5 text-[10px] capitalize transition-colors",
                                lead.status === status
                                  ? "border-primary/50 bg-primary/15 text-foreground"
                                  : "border-border text-muted-foreground hover:text-foreground",
                              )}
                            >
                              {status}
                            </button>
                          ))}
                        </div>
                      </Td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </TabsContent>

        <TabsContent value="companies" className="mt-6">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {data.companies
              .filter((company) => (term ? company.name.toLowerCase().includes(term) : true))
              .map((company) => (
                <div key={company.id} className="rounded-xl border border-border bg-card/50 p-4">
                  <div className="flex items-center gap-2">
                    <Building2 className="size-4 text-muted-foreground" />
                    <p className="text-sm font-medium">{company.name}</p>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {company.industry ?? "—"} · {company.size ?? "—"}
                  </p>
                  <p className="text-xs text-muted-foreground">{company.domain ?? ""}</p>
                </div>
              ))}
          </div>
        </TabsContent>

        <TabsContent value="customers" className="mt-6">
          <div className="overflow-hidden rounded-xl border border-border">
            <table className="w-full text-sm">
              <thead className="bg-elevated/60 text-left">
                <tr>
                  <Th>Customer</Th>
                  <Th>MRR</Th>
                  <Th>Health</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {data.customers
                  .filter((customer) => (term ? customer.name.toLowerCase().includes(term) : true))
                  .map((customer) => (
                    <tr key={customer.id} className="border-t border-border">
                      <Td>
                        <p className="font-medium">{customer.name}</p>
                        <p className="text-[11px] text-muted-foreground">{customer.email ?? "—"}</p>
                      </Td>
                      <Td>
                        <span className="metric">{money(Number(customer.mrr ?? 0))}</span>
                      </Td>
                      <Td>{customer.health_score ?? "—"}</Td>
                      <Td className="capitalize">{customer.status ?? "—"}</Td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </TabsContent>
      </Tabs>
    </AppShell>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-card/50 p-4">
      <p className="micro-label">{label}</p>
      <p className="metric mt-2 text-2xl">{value}</p>
    </div>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return <th className="px-4 py-3 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{children}</th>;
}

function Td({ children, className }: { children: React.ReactNode; className?: string }) {
  return <td className={cn("px-4 py-3 align-top", className)}>{children}</td>;
}

type Company = { id: string; name: string };

function NewDealDialog({
  companies,
  onCreate,
}: {
  companies: Company[];
  onCreate: (input: {
    name: string;
    value: number;
    stage: Stage;
    probability: number;
    companyId?: string | null;
    expectedClose?: string | null;
  }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [value, setValue] = useState("25000");
  const [stage, setStage] = useState<Stage>("lead");
  const [probability, setProbability] = useState("30");
  const [companyId, setCompanyId] = useState("");
  const [expectedClose, setExpectedClose] = useState("");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="size-4" /> Deal
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New deal</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <Row label="Deal name">
            <Input value={name} onChange={(event) => setName(event.target.value)} />
          </Row>
          <div className="grid grid-cols-2 gap-3">
            <Row label="Value (USD)">
              <Input
                type="number"
                value={value}
                onChange={(event) => setValue(event.target.value)}
              />
            </Row>
            <Row label="Probability %">
              <Input
                type="number"
                value={probability}
                onChange={(event) => setProbability(event.target.value)}
              />
            </Row>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Row label="Stage">
              <select
                value={stage}
                onChange={(event) => setStage(event.target.value as Stage)}
                className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm capitalize"
              >
                {STAGES.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </Row>
            <Row label="Expected close">
              <Input
                type="date"
                value={expectedClose}
                onChange={(event) => setExpectedClose(event.target.value)}
              />
            </Row>
          </div>
          <Row label="Company">
            <select
              value={companyId}
              onChange={(event) => setCompanyId(event.target.value)}
              className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
            >
              <option value="">No company</option>
              {companies.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </select>
          </Row>
        </div>
        <DialogFooter>
          <Button
            disabled={!name.trim()}
            onClick={() => {
              onCreate({
                name: name.trim(),
                value: Number(value) || 0,
                stage,
                probability: Math.min(100, Math.max(0, Number(probability) || 0)),
                companyId: companyId || null,
                expectedClose: expectedClose || null,
              });
              setOpen(false);
              setName("");
            }}
          >
            Create deal
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function NewLeadDialog({
  companies,
  onCreate,
}: {
  companies: Company[];
  onCreate: (input: {
    fullName: string;
    email?: string | null;
    title?: string | null;
    source?: string | null;
    score: number;
    companyId?: string | null;
  }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [title, setTitle] = useState("");
  const [score, setScore] = useState("50");
  const [companyId, setCompanyId] = useState("");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Plus className="size-4" /> Lead
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New lead</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <Row label="Full name">
            <Input value={fullName} onChange={(event) => setFullName(event.target.value)} />
          </Row>
          <Row label="Email">
            <Input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </Row>
          <div className="grid grid-cols-2 gap-3">
            <Row label="Title">
              <Input value={title} onChange={(event) => setTitle(event.target.value)} />
            </Row>
            <Row label="Score">
              <Input
                type="number"
                value={score}
                onChange={(event) => setScore(event.target.value)}
              />
            </Row>
          </div>
          <Row label="Company">
            <select
              value={companyId}
              onChange={(event) => setCompanyId(event.target.value)}
              className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
            >
              <option value="">No company</option>
              {companies.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </select>
          </Row>
        </div>
        <DialogFooter>
          <Button
            disabled={!fullName.trim()}
            onClick={() => {
              onCreate({
                fullName: fullName.trim(),
                email: email.trim() || null,
                title: title.trim() || null,
                source: "manual",
                score: Math.min(100, Math.max(0, Number(score) || 0)),
                companyId: companyId || null,
              });
              setOpen(false);
              setFullName("");
            }}
          >
            Add lead
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label className="micro-label">{label}</Label>
      {children}
    </div>
  );
}
