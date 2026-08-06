# FounderOS — Slice 2: Premium redesign, four new modules, hardened auth

## 1. Visual redesign — Midnight & Platinum

A full re-skin of the existing app (landing, auth, shell, dashboard, chat) plus every new module, aimed at the restrained, expensive feel of top-tier enterprise software.

- Palette: ink blue-black surfaces (#080B12 base, #121722 elevated), platinum text/accents (#C7D0DB, #F7F9FC), one cool accent for positive/negative data states. Amber is retired.
- Typography: tight tracking, large numerals for KPIs, uppercase micro-labels, clear three-level hierarchy.
- Surfaces: hairline borders instead of heavy cards, soft depth, subtle glass only on the top bar and overlays, generous whitespace on a strict grid.
- Motion: quiet — 150–250ms fades and lifts, no bouncing.
- All values land as design tokens in the global stylesheet, so no component hardcodes a color.

## 2. New modules

**CRM + Deals pipeline**
- Companies, leads and customers lists with search, filters and detail drawers.
- Deals kanban across the six stages with drag-to-move, value/probability, and weighted forecast summary.
- Create/edit/delete for deals and leads; activity trail entries recorded on changes.

**Tasks board**
- Kanban across backlog → done, grouped by project, with priority, assignee and due date.
- Drag between columns, inline create, quick edit, overdue highlighting.

**Knowledge Base + Documents**
- Documents list with upload to secure storage, title/status/size, and preview.
- Text extraction into the memory store with embeddings so the AI chat can cite uploaded docs.
- Semantic search page over company memory with source and relevance shown.

**Meeting Assistant**
- Meetings list and detail: attendees, transcript, AI summary, action items.
- "Generate summary + action items" from transcript; approved action items can be pushed into Tasks.
- Meeting summaries written back into long-term memory.

Sidebar navigation updates so these four move from "soon" to live; the remaining roadmap modules stay marked as upcoming.

## 3. Hardened sign-up and sign-in (email + Google)

- Password policy: minimum length and complexity enforced client-side and by the backend, plus leaked-password checking against known breaches.
- Schema validation on every auth field with clear inline errors; email normalization and trimming.
- Email confirmation stays required on sign-up (no silent auto-login); a dedicated confirm + resend state.
- Full password-reset flow: request page and a dedicated reset-password page that verifies the recovery link.
- Google sign-in via the managed broker, returning to a public callback and only then navigating to the intended page.
- Throttling on repeated failed attempts, generic failure messaging (no account enumeration), and auth events written to the audit log.
- Session hygiene: single auth-state listener, cache teardown and history-replacing redirect on sign-out.

## Technical notes

- Data access through authenticated server functions with the existing multi-tenant RLS helpers; every new read/write scoped by organization membership.
- Reads use route loaders priming TanStack Query with suspense queries; writes use mutations with targeted cache invalidation.
- Documents use a private storage bucket with owner/org-scoped storage policies; embeddings via the AI gateway embedding model into the existing pgvector memory table.
- A migration adds the failed-login throttle records and any missing indexes; auth email templates and leaked-password protection are configured through backend auth settings.
- Each route gets its own unique page title and social metadata.
- Seed data extends to the new modules so every screen is populated on first sign-in.
