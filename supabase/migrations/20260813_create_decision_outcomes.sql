-- supabase/migrations/20260813_create_decision_outcomes.sql

create table if not exists public.decision_outcomes (
  id uuid primary key default gen_random_uuid(),
  decision_id uuid not null references public.decisions(id) on delete cascade,
  org_id uuid not null,
  recorder_id uuid,
  outcome jsonb,
  recorded_at timestamptz not null default now()
);

create index if not exists idx_decision_outcomes_decision on public.decision_outcomes (decision_id);

alter table public.decision_outcomes enable row level security;
create policy "org members can insert outcomes" on public.decision_outcomes for insert with check (public.is_org_member(org_id));
create policy "org members can select outcomes" on public.decision_outcomes for select using (public.is_org_member(org_id));

