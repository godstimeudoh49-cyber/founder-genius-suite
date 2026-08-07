import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { addTask, getTaskBoard, moveTaskStatus, removeTask } from "@/lib/modules.functions";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/tasks")({
  head: () => ({
    meta: [
      { title: "Tasks Board — FounderOS" },
      {
        name: "description",
        content:
          "Kanban execution board across backlog, todo, in progress, blocked and done, grouped by project.",
      },
      { property: "og:title", content: "Tasks Board — FounderOS" },
      { property: "og:description", content: "Run execution across every project." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TasksPage,
});

const COLUMNS = ["backlog", "todo", "in_progress", "blocked", "done"] as const;
type Status = (typeof COLUMNS)[number];
const PRIORITIES = ["low", "medium", "high", "urgent"] as const;
type Priority = (typeof PRIORITIES)[number];

const PRIORITY_STYLE: Record<Priority, string> = {
  low: "text-muted-foreground border-border",
  medium: "text-foreground border-border",
  high: "text-warning border-warning/40",
  urgent: "text-destructive border-destructive/40",
};

function TasksPage() {
  const fetchBoard = useServerFn(getTaskBoard);
  const queryClient = useQueryClient();
  const [projectFilter, setProjectFilter] = useState("all");

  const { data, isPending, error } = useQuery({
    queryKey: ["tasks"],
    queryFn: () => fetchBoard({ data: undefined }),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["tasks"] });
    void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  };

  const move = useMutation({
    mutationFn: useServerFn(moveTaskStatus),
    onSuccess: invalidate,
    onError: (e: Error) => toast.error(e.message),
  });
  const create = useMutation({
    mutationFn: useServerFn(addTask),
    onSuccess: () => {
      toast.success("Task created");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const destroy = useMutation({
    mutationFn: useServerFn(removeTask),
    onSuccess: invalidate,
    onError: (e: Error) => toast.error(e.message),
  });

  const projectName = useMemo(() => {
    const map = new Map<string, string>();
    for (const project of data?.projects ?? []) map.set(project.id, project.name);
    return map;
  }, [data]);

  if (error) {
    return (
      <AppShell title="Tasks">
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
          {error instanceof Error ? error.message : "Failed to load tasks"}
        </div>
      </AppShell>
    );
  }

  if (isPending || !data) {
    return (
      <AppShell title="Tasks" subtitle="Loading execution board…">
        <div className="grid gap-3 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, index) => (
            <Skeleton key={index} className="h-72 rounded-xl" />
          ))}
        </div>
      </AppShell>
    );
  }

  const tasks = data.tasks.filter((task) =>
    projectFilter === "all" ? true : task.project_id === projectFilter,
  );
  const today = new Date().toISOString().slice(0, 10);

  return (
    <AppShell
      title="Tasks"
      subtitle={`${tasks.length} tasks · ${data.projects.length} projects · ${data.memberCount} members`}
      orgName={data.workspace.orgName}
      plan={data.workspace.plan}
      actions={
        <div className="flex items-center gap-2">
          <select
            value={projectFilter}
            onChange={(event) => setProjectFilter(event.target.value)}
            className="h-9 rounded-md border border-input bg-transparent px-3 text-sm"
          >
            <option value="all">All projects</option>
            {data.projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
          <NewTaskDialog
            projects={data.projects}
            onCreate={(input) => create.mutate({ data: input })}
          />
        </div>
      }
    >
      <div className="grid gap-3 overflow-x-auto lg:grid-cols-5">
        {COLUMNS.map((status) => {
          const column = tasks.filter((task) => task.status === status);
          return (
            <div
              key={status}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                const taskId = event.dataTransfer.getData("text/task");
                if (taskId) move.mutate({ data: { taskId, status } });
              }}
              className="min-w-[230px] rounded-xl border border-border bg-card/50 p-3"
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="micro-label">{status.replace("_", " ")}</span>
                <Badge variant="outline">{column.length}</Badge>
              </div>
              <div className="space-y-2">
                {column.map((task) => {
                  const overdue =
                    task.due_date && task.status !== "done" && task.due_date < today;
                  return (
                    <div
                      key={task.id}
                      draggable
                      onDragStart={(event) => event.dataTransfer.setData("text/task", task.id)}
                      className={cn(
                        "group cursor-grab rounded-lg border bg-elevated/70 p-3 transition-colors hover:border-primary/40",
                        overdue ? "border-destructive/40" : "border-border",
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium leading-tight">{task.title}</p>
                        <button
                          type="button"
                          aria-label={`Delete ${task.title}`}
                          onClick={() => destroy.mutate({ data: { taskId: task.id } })}
                          className="opacity-0 transition-opacity group-hover:opacity-100"
                        >
                          <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                        </button>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span
                          className={cn(
                            "rounded-full border px-2 py-0.5 text-[10px] capitalize",
                            PRIORITY_STYLE[(task.priority ?? "medium") as Priority],
                          )}
                        >
                          {task.priority ?? "medium"}
                        </span>
                        {task.project_id ? (
                          <span className="text-[10px] text-muted-foreground">
                            {projectName.get(task.project_id) ?? "—"}
                          </span>
                        ) : null}
                      </div>
                      {task.due_date ? (
                        <p
                          className={cn(
                            "mt-2 text-[11px]",
                            overdue ? "text-destructive" : "text-muted-foreground",
                          )}
                        >
                          Due {task.due_date}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
                {column.length === 0 ? (
                  <p className="py-6 text-center text-[11px] text-muted-foreground">
                    Drop tasks here
                  </p>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </AppShell>
  );
}

function NewTaskDialog({
  projects,
  onCreate,
}: {
  projects: Array<{ id: string; name: string }>;
  onCreate: (input: {
    title: string;
    status: Status;
    priority: Priority;
    projectId?: string | null;
    dueDate?: string | null;
    description?: string | null;
  }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [status, setStatus] = useState<Status>("todo");
  const [priority, setPriority] = useState<Priority>("medium");
  const [projectId, setProjectId] = useState("");
  const [dueDate, setDueDate] = useState("");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="size-4" /> Task
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New task</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label className="micro-label">Title</Label>
            <Input value={title} onChange={(event) => setTitle(event.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label className="micro-label">Status</Label>
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value as Status)}
                className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm capitalize"
              >
                {COLUMNS.map((option) => (
                  <option key={option} value={option}>
                    {option.replace("_", " ")}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label className="micro-label">Priority</Label>
              <select
                value={priority}
                onChange={(event) => setPriority(event.target.value as Priority)}
                className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm capitalize"
              >
                {PRIORITIES.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label className="micro-label">Project</Label>
              <select
                value={projectId}
                onChange={(event) => setProjectId(event.target.value)}
                className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
              >
                <option value="">No project</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label className="micro-label">Due date</Label>
              <Input
                type="date"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
              />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button
            disabled={!title.trim()}
            onClick={() => {
              onCreate({
                title: title.trim(),
                status,
                priority,
                projectId: projectId || null,
                dueDate: dueDate || null,
              });
              setOpen(false);
              setTitle("");
            }}
          >
            Create task
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
