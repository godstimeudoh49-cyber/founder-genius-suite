import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CalendarDays, ListChecks, Loader2, Plus, Sparkles, Users } from "lucide-react";
import {
  addMeeting,
  generateMeetingSummary,
  getMeetings,
  pushMeetingActionItems,
} from "@/lib/modules.functions";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/meetings")({
  head: () => ({
    meta: [
      { title: "Meeting Assistant — FounderOS" },
      {
        name: "description",
        content:
          "Log meetings, generate AI summaries and action items from transcripts, and push them straight into tasks.",
      },
      { property: "og:title", content: "Meeting Assistant — FounderOS" },
      { property: "og:description", content: "Every meeting becomes decisions and action items." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MeetingsPage,
});

type ActionItem = { title?: string; owner?: string | null; due?: string | null };

function actionItems(value: unknown): ActionItem[] {
  return Array.isArray(value) ? (value as ActionItem[]) : [];
}

function attendeeList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((entry) => String(entry));
  return [];
}

function MeetingsPage() {
  const fetchMeetings = useServerFn(getMeetings);
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { data, isPending, error } = useQuery({
    queryKey: ["meetings"],
    queryFn: () => fetchMeetings({ data: undefined }),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["meetings"] });
    void queryClient.invalidateQueries({ queryKey: ["tasks"] });
    void queryClient.invalidateQueries({ queryKey: ["knowledge"] });
  };

  const create = useMutation({
    mutationFn: useServerFn(addMeeting),
    onSuccess: () => {
      toast.success("Meeting logged");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const summarise = useMutation({
    mutationFn: useServerFn(generateMeetingSummary),
    onSuccess: () => {
      toast.success("Summary and action items generated");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const push = useMutation({
    mutationFn: useServerFn(pushMeetingActionItems),
    onSuccess: (result: { created: number }) => {
      toast.success(`${result.created} action items added to tasks`);
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (error) {
    return (
      <AppShell title="Meeting Assistant">
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
          {error instanceof Error ? error.message : "Failed to load meetings"}
        </div>
      </AppShell>
    );
  }

  if (isPending || !data) {
    return (
      <AppShell title="Meeting Assistant" subtitle="Loading meetings…">
        <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
          <Skeleton className="h-96 rounded-xl" />
          <Skeleton className="h-96 rounded-xl" />
        </div>
      </AppShell>
    );
  }

  const selected = data.meetings.find((meeting) => meeting.id === selectedId) ?? data.meetings[0];

  return (
    <AppShell
      title="Meeting Assistant"
      subtitle={`${data.meetings.length} meetings captured`}
      orgName={data.workspace.orgName}
      plan={data.workspace.plan}
      actions={<NewMeetingDialog onCreate={(input) => create.mutate({ data: input })} />}
    >
      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <div className="space-y-2">
          {data.meetings.map((meeting) => (
            <button
              key={meeting.id}
              type="button"
              onClick={() => setSelectedId(meeting.id)}
              className={cn(
                "w-full rounded-xl border p-4 text-left transition-colors",
                selected?.id === meeting.id
                  ? "border-primary/50 bg-elevated"
                  : "border-border bg-card/50 hover:border-primary/30",
              )}
            >
              <p className="text-sm font-medium leading-tight">{meeting.title}</p>
              <p className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <CalendarDays className="size-3" />
                {new Date(meeting.starts_at).toLocaleString()} · {meeting.duration_minutes}m
              </p>
              <div className="mt-2 flex gap-1.5">
                {meeting.summary ? (
                  <Badge variant="outline">Summarised</Badge>
                ) : (
                  <Badge variant="outline" className="text-muted-foreground">
                    Needs summary
                  </Badge>
                )}
              </div>
            </button>
          ))}
          {data.meetings.length === 0 ? (
            <p className="rounded-xl border border-border bg-card/50 p-6 text-sm text-muted-foreground">
              Log a meeting with its transcript and the assistant will extract decisions, risks and
              action items.
            </p>
          ) : null}
        </div>

        {selected ? (
          <div className="rounded-xl border border-border bg-card/50 p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-medium tracking-tight">{selected.title}</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {new Date(selected.starts_at).toLocaleString()} · {selected.duration_minutes}
                  &nbsp;minutes
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  onClick={() => summarise.mutate({ data: { meetingId: selected.id } })}
                  disabled={summarise.isPending}
                >
                  {summarise.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Sparkles className="size-4" />
                  )}
                  Generate summary
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => push.mutate({ data: { meetingId: selected.id } })}
                  disabled={push.isPending}
                >
                  <ListChecks className="size-4" /> Push to tasks
                </Button>
              </div>
            </div>

            {attendeeList(selected.attendees).length > 0 ? (
              <div className="mt-5 flex flex-wrap items-center gap-2">
                <Users className="size-3.5 text-muted-foreground" />
                {attendeeList(selected.attendees).map((attendee) => (
                  <Badge key={attendee} variant="outline">
                    {attendee}
                  </Badge>
                ))}
              </div>
            ) : null}

            <section className="mt-6">
              <p className="micro-label">AI summary</p>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {selected.summary ?? "No summary yet — generate one from the transcript."}
              </p>
            </section>

            <section className="mt-6">
              <p className="micro-label">Action items</p>
              <ul className="mt-2 space-y-2">
                {actionItems(selected.action_items).map((item, index) => (
                  <li
                    key={`${item.title ?? "item"}-${index}`}
                    className="rounded-lg border border-border bg-elevated/60 px-3 py-2 text-sm"
                  >
                    {item.title}
                    {item.owner ? (
                      <span className="ml-2 text-[11px] text-muted-foreground">{item.owner}</span>
                    ) : null}
                    {item.due ? (
                      <span className="ml-2 text-[11px] text-muted-foreground">due {item.due}</span>
                    ) : null}
                  </li>
                ))}
                {actionItems(selected.action_items).length === 0 ? (
                  <li className="text-sm text-muted-foreground">No action items extracted yet.</li>
                ) : null}
              </ul>
            </section>

            <section className="mt-6">
              <p className="micro-label">Transcript</p>
              <p className="mt-2 max-h-72 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                {selected.transcript ?? "No transcript attached."}
              </p>
            </section>
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}

function NewMeetingDialog({
  onCreate,
}: {
  onCreate: (input: {
    title: string;
    startsAt: string;
    durationMinutes: number;
    transcript?: string | null;
  }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [startsAt, setStartsAt] = useState(new Date().toISOString().slice(0, 16));
  const [duration, setDuration] = useState("30");
  const [transcript, setTranscript] = useState("");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="size-4" /> Meeting
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Log a meeting</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label className="micro-label">Title</Label>
            <Input value={title} onChange={(event) => setTitle(event.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label className="micro-label">Starts at</Label>
              <Input
                type="datetime-local"
                value={startsAt}
                onChange={(event) => setStartsAt(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label className="micro-label">Duration (min)</Label>
              <Input
                type="number"
                value={duration}
                onChange={(event) => setDuration(event.target.value)}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label className="micro-label">Transcript</Label>
            <Textarea
              rows={8}
              value={transcript}
              onChange={(event) => setTranscript(event.target.value)}
              placeholder="Paste the meeting transcript to unlock AI summaries."
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            disabled={!title.trim()}
            onClick={() => {
              onCreate({
                title: title.trim(),
                startsAt: new Date(startsAt).toISOString(),
                durationMinutes: Number(duration) || 30,
                transcript: transcript.trim() || null,
              });
              setOpen(false);
              setTitle("");
              setTranscript("");
            }}
          >
            Save meeting
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
