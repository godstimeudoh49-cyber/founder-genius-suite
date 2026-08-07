import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { FileText, Loader2, Search, Sparkles, Trash2, Upload } from "lucide-react";
import {
  addNote,
  getKnowledge,
  indexDocument,
  removeDocument,
  searchKnowledge,
} from "@/lib/modules.functions";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/knowledge")({
  head: () => ({
    meta: [
      { title: "Knowledge Base — FounderOS" },
      {
        name: "description",
        content:
          "Upload documents, capture notes and run semantic search across your company's long-term AI memory.",
      },
      { property: "og:title", content: "Knowledge Base — FounderOS" },
      { property: "og:description", content: "Your company memory, searchable by meaning." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: KnowledgePage,
});

type SearchResult = {
  id: string;
  title: string | null;
  content: string | null;
  source: string | null;
  similarity: number | null;
};

function bytes(size: number | null) {
  if (!size) return "—";
  if (size >= 1_000_000) return `${(size / 1_000_000).toFixed(1)} MB`;
  if (size >= 1_000) return `${(size / 1_000).toFixed(0)} KB`;
  return `${size} B`;
}

function KnowledgePage() {
  const fetchKnowledge = useServerFn(getKnowledge);
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [uploading, setUploading] = useState(false);

  const { data, isPending, error } = useQuery({
    queryKey: ["knowledge"],
    queryFn: () => fetchKnowledge({ data: undefined }),
  });

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ["knowledge"] });

  const ingest = useServerFn(indexDocument);
  const destroy = useMutation({
    mutationFn: useServerFn(removeDocument),
    onSuccess: () => {
      toast.success("Document removed");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const note = useMutation({
    mutationFn: useServerFn(addNote),
    onSuccess: () => {
      toast.success("Note added to memory");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const search = useMutation({
    mutationFn: useServerFn(searchKnowledge),
    onSuccess: (payload: { results: unknown }) => setResults(payload.results as SearchResult[]),
    onError: (e: Error) => toast.error(e.message),
  });

  async function handleFiles(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const text = await file.text();
        await ingest({
          data: {
            title: file.name,
            content: text,
            mimeType: file.type || "text/plain",
            sizeBytes: file.size,
          },
        });
      }
      toast.success("Documents indexed into company memory");
      invalidate();
    } catch (uploadError) {
      toast.error(uploadError instanceof Error ? uploadError.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  if (error) {
    return (
      <AppShell title="Knowledge Base">
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
          {error instanceof Error ? error.message : "Failed to load knowledge base"}
        </div>
      </AppShell>
    );
  }

  if (isPending || !data) {
    return (
      <AppShell title="Knowledge Base" subtitle="Loading company memory…">
        <div className="grid gap-4 lg:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-48 rounded-xl" />
          ))}
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Knowledge Base"
      subtitle={`${data.documents.length} documents · ${data.memoryCount} memories indexed`}
      orgName={data.workspace.orgName}
      plan={data.workspace.plan}
      actions={
        <div className="flex items-center gap-2">
          <NoteDialog onCreate={(input) => note.mutate({ data: input })} />
          <Button size="sm" asChild disabled={uploading}>
            <label className="cursor-pointer">
              {uploading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Upload className="size-4" />
              )}
              Upload
              <input
                type="file"
                multiple
                accept=".txt,.md,.csv,.json,text/*"
                className="hidden"
                onChange={(event) => void handleFiles(event.target.files)}
              />
            </label>
          </Button>
        </div>
      }
    >
      <Tabs defaultValue="search">
        <TabsList>
          <TabsTrigger value="search">Semantic search</TabsTrigger>
          <TabsTrigger value="documents">Documents</TabsTrigger>
          <TabsTrigger value="memory">Memory</TabsTrigger>
        </TabsList>

        <TabsContent value="search" className="mt-6 space-y-4">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (query.trim()) search.mutate({ data: { query: query.trim() } });
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Ask your company memory anything…"
                className="pl-9"
              />
            </div>
            <Button type="submit" disabled={search.isPending || !query.trim()}>
              {search.isPending ? <Loader2 className="size-4 animate-spin" /> : "Search"}
            </Button>
          </form>

          {results === null ? (
            <p className="rounded-xl border border-border bg-card/50 p-6 text-sm text-muted-foreground">
              Search runs on meaning, not keywords — documents, meeting summaries and notes are all
              embedded into the same memory store your AI agents read from.
            </p>
          ) : results.length === 0 ? (
            <p className="rounded-xl border border-border bg-card/50 p-6 text-sm text-muted-foreground">
              No memories matched that query yet.
            </p>
          ) : (
            <div className="space-y-3">
              {results.map((result) => (
                <div key={result.id} className="rounded-xl border border-border bg-card/50 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-medium">{result.title ?? "Untitled memory"}</p>
                    <Badge variant="outline" className="capitalize">
                      {result.source ?? "memory"} ·{" "}
                      {Math.round((result.similarity ?? 0) * 100)}%
                    </Badge>
                  </div>
                  <p className="mt-2 line-clamp-4 text-sm leading-relaxed text-muted-foreground">
                    {result.content}
                  </p>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="documents" className="mt-6">
          <div className="space-y-2">
            {data.documents.map((document) => (
              <div
                key={document.id}
                className="group flex items-center gap-3 rounded-xl border border-border bg-card/50 p-4"
              >
                <FileText className="size-4 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{document.title}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {document.mime_type ?? "text/plain"} · {bytes(document.size_bytes)} ·{" "}
                    {document.status}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={`Delete ${document.title}`}
                  onClick={() => destroy.mutate({ data: { documentId: document.id } })}
                  className="opacity-0 transition-opacity group-hover:opacity-100"
                >
                  <Trash2 className="size-4 text-muted-foreground hover:text-destructive" />
                </button>
              </div>
            ))}
            {data.documents.length === 0 ? (
              <p className="rounded-xl border border-border bg-card/50 p-6 text-sm text-muted-foreground">
                Upload a text, markdown, CSV or JSON file and it becomes searchable memory your
                agents can cite.
              </p>
            ) : null}
          </div>
        </TabsContent>

        <TabsContent value="memory" className="mt-6">
          <div className="grid gap-3 lg:grid-cols-2">
            {data.memories.map((memory) => (
              <div key={memory.id} className="rounded-xl border border-border bg-card/50 p-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-medium">{memory.title ?? "Untitled"}</p>
                  <Badge variant="outline" className="capitalize">
                    {memory.source ?? "memory"}
                  </Badge>
                </div>
                <p className="mt-2 line-clamp-4 text-sm leading-relaxed text-muted-foreground">
                  {memory.content}
                </p>
              </div>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </AppShell>
  );
}

function NoteDialog({
  onCreate,
}: {
  onCreate: (input: { title: string; content: string }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Sparkles className="size-4" /> Note
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Capture a memory</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label className="micro-label">Title</Label>
            <Input value={title} onChange={(event) => setTitle(event.target.value)} />
          </div>
          <div className="space-y-2">
            <Label className="micro-label">Content</Label>
            <Textarea
              rows={7}
              value={content}
              onChange={(event) => setContent(event.target.value)}
              placeholder="Strategy, decision, customer insight…"
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            disabled={!title.trim() || content.trim().length < 10}
            onClick={() => {
              onCreate({ title: title.trim(), content: content.trim() });
              setOpen(false);
              setTitle("");
              setContent("");
            }}
          >
            Save to memory
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
