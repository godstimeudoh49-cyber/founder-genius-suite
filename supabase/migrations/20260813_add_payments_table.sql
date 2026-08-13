-- supabase/migrations/20260813_add_payments_table.sql

-- Payments / provider events table for idempotent webhook processing
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  provider text not null,
  provider_charge_id text,
  provider_reference text,
  kind text not null,
  amount numeric(14,2) not null default 0,
  currency text not null default 'USD',
  status text not null,
  metadata jsonb not null default '{}'::jsonb,
  raw jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create unique index if not exists idx_payments_provider_charge on public.payments (provider, provider_charge_id);
create index if not exists idx_payments_org on public.payments (org_id);

-- Grant minimal rights; writing done server-side via service role
grant select, insert on public.payments to authenticated;
grant all on public.payments to service_role;
alter table public.payments enable row level security;

create policy "org members insert payments" on public.payments for insert to authenticated with check (public.is_org_member(org_id));
create policy "org members read payments" on public.payments for select to authenticated using (public.is_org_member(org_id));

create trigger t_payments_updated before update on public.payments for each row execute function public.touch_updated_at();
